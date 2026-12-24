package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.GeocodeResult
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.RouteAvoid
import com.nortia.app.data.RoutePlan
import com.nortia.app.data.Track
import com.nortia.app.data.trackRouteStops
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// ── Rutas ───────────────────────────────────────────────────────────────

internal fun NortiaViewModel.clearRouteResultForNewPlan() {
    route.value = null
    routeOptions.value = emptyList()
    plannerField.value = PlannerField.DESTINATION
    routeError.value = null
    map()?.setRoute(null)
}

fun NortiaViewModel.openRoutePlanner(destination: GeocodeResult? = null) {
    routeError.value = null
    plannerField.value = PlannerField.DESTINATION
    routeStops.value = emptyList()
    val chosen = destination ?: routeDestination.value ?: selectedResult.value
    if (destination != null) routeDestination.value = chosen
    else if (routeDestination.value == null) routeDestination.value = chosen
    val loc = userLocation.value
    if (loc != null) {
        routeOrigin.value = GeocodeResult("current", Strings.tr("Mi ubicación"), null, loc.lat, loc.lng, null)
    }
    plannerQuery.value = chosen?.label.orEmpty()
    plannerResults.value = emptyList()
    plannerSearchError.value = null
    screen.value = AppScreen.RoutePlanner
}

/** Abre Rutas con un destino concreto (p. ej. un punto marcado) y calcula. */
fun NortiaViewModel.openRouteTo(lat: Double, lng: Double, label: String? = null): Boolean {
    if (!lat.isFinite() || !lng.isFinite() || lat !in -90.0..90.0 || lng !in -180.0..180.0) return false
    clearRouteResultForNewPlan()
    routeStops.value = emptyList()
    val cleanLabel = label?.trim()?.take(120)?.takeIf { it.isNotEmpty() }
        ?: Strings.tr("Punto seleccionado")
    val destination = GeocodeResult(
        id = "point-${String.format(java.util.Locale.US, "%.5f-%.5f", lat, lng)}",
        label = cleanLabel,
        detail = formatRouteCoords(lat, lng),
        lat = lat,
        lng = lng,
        type = null,
    )
    routeDestination.value = destination
    applyCurrentOriginIfAvailable()
    plannerQuery.value = destination.label
    plannerResults.value = emptyList()
    plannerSearchError.value = null
    screen.value = AppScreen.RoutePlanner
    calculateRoute()
    return true
}

/** Rellena origen, puntos marcados y fin de un recorrido y recalcula con Valhalla. */
fun NortiaViewModel.openTrackAsRoute(track: Track, autoCalculate: Boolean = true): Boolean {
    val routeStopsData = trackRouteStops(track, maxRouteStops) ?: return false
    clearRouteResultForNewPlan()
    if (track.mode in routeModes) routeMode.value = track.mode
    routeOrigin.value = GeocodeResult(
        id = "track-origin-${track.id}",
        label = Strings.tr("Inicio del recorrido"),
        detail = formatRouteCoords(routeStopsData.origin.lat, routeStopsData.origin.lng),
        lat = routeStopsData.origin.lat,
        lng = routeStopsData.origin.lng,
        type = null,
    )
    routeStops.value = routeStopsData.stops.mapIndexed { index, stop ->
        GeocodeResult(
            id = "track-stop-${track.id}-$index",
            label = stop.label?.trim()?.take(120)?.takeIf { it.isNotEmpty() }
                ?: Strings.trf("Punto {0}", index + 1),
            detail = formatRouteCoords(stop.lat, stop.lng),
            lat = stop.lat,
            lng = stop.lng,
            type = null,
        )
    }
    val destination = GeocodeResult(
        id = "track-destination-${track.id}",
        label = Strings.tr("Fin del recorrido"),
        detail = formatRouteCoords(routeStopsData.destination.lat, routeStopsData.destination.lng),
        lat = routeStopsData.destination.lat,
        lng = routeStopsData.destination.lng,
        type = null,
    )
    routeDestination.value = destination
    plannerQuery.value = destination.label
    plannerResults.value = emptyList()
    plannerSearchError.value = null
    screen.value = AppScreen.RoutePlanner
    if (autoCalculate) calculateRoute()
    return true
}

fun NortiaViewModel.useTrackAsRoute(trackId: String): Boolean {
    val track = findTrack(trackId) ?: return false
    return openTrackAsRoute(track)
}

/** Cambia lo que se busca: origen, una parada nueva o el destino. */
fun NortiaViewModel.editPlannerField(field: PlannerField) {
    plannerSearchJob?.cancel()
    plannerSearchLoading.value = false
    plannerSearchError.value = null
    plannerResults.value = emptyList()
    plannerField.value = field
    plannerQuery.value =
        if (field == PlannerField.DESTINATION) routeDestination.value?.label.orEmpty() else ""
}

/** Aplica el resultado elegido al dato que se estaba buscando. */
fun NortiaViewModel.choosePlannerResult(result: GeocodeResult) {
    when (plannerField.value) {
        PlannerField.DESTINATION -> return setRouteDestination(result)
        PlannerField.ORIGIN -> setRouteOrigin(result)
        PlannerField.STOP -> addRouteStop(result)
    }
    editPlannerField(PlannerField.DESTINATION)
}

fun NortiaViewModel.setRouteAvoid(avoid: RouteAvoid) {
    routeAvoid.value = avoid
}

fun NortiaViewModel.selectRouteOption(plan: RoutePlan) {
    if (plan !in routeOptions.value) return
    route.value = plan
    map()?.setRoute(plan)
    map()?.fitRoute(plan)
}

fun NortiaViewModel.setRouteOrigin(result: GeocodeResult) {
    routeOrigin.value = result
}

fun NortiaViewModel.setRouteDestination(result: GeocodeResult) {
    plannerSearchJob?.cancel()
    plannerSearchLoading.value = false
    plannerSearchError.value = null
    routeDestination.value = result
    plannerQuery.value = result.label
    plannerResults.value = emptyList()
}

fun NortiaViewModel.clearRouteDestination() {
    routeDestination.value = null
}

fun NortiaViewModel.addRouteStop(result: GeocodeResult) {
    if (routeStops.value.size >= maxRouteStops) return
    routeStops.value = routeStops.value + result
}

fun NortiaViewModel.removeRouteStop(index: Int) {
    val current = routeStops.value
    if (index !in current.indices) return
    routeStops.value = current.filterIndexed { i, _ -> i != index }
}

fun NortiaViewModel.onPlannerQueryChange(query: String) {
    plannerQuery.value = query
    plannerSearchJob?.cancel()
    plannerSearchError.value = null
    val destination = routeDestination.value
    if (plannerField.value == PlannerField.DESTINATION &&
        destination != null && query.trim() == destination.label.trim()
    ) {
        plannerResults.value = emptyList()
        plannerSearchLoading.value = false
        return
    }
    val text = query.trim()
    if (text.length < 3) {
        plannerResults.value = emptyList()
        plannerSearchLoading.value = false
        return
    }
    plannerSearchJob = viewModelScope.launch {
        delay(450)
        plannerSearchLoading.value = true
        try {
            plannerResults.value = ApiClient.searchPlaces(text, map()?.visibleBounds())
            plannerSearchError.value = null
        } catch (e: ApiException) {
            plannerResults.value = emptyList()
            plannerSearchError.value = e.message ?: Strings.tr("No pudimos buscar lugares.")
        } finally {
            plannerSearchLoading.value = false
        }
    }
}

fun NortiaViewModel.setRouteMode(mode: String) {
    if (mode in routeModes) routeMode.value = mode
}

fun NortiaViewModel.calculateRoute() {
    val destination = routeDestination.value
    if (destination == null) {
        routeError.value = Strings.tr("Elige un destino.")
        return
    }
    if (routeOrigin.value.id == NortiaViewModel.UNKNOWN_ORIGIN.id) {
        // Nunca se inventa el punto de partida: se pide la ubicación o se avisa.
        routeLoading.value = true
        routeError.value = null
        LocationHelper.getCurrentLocation(app) { location ->
            routeLoading.value = false
            if (location == null) {
                routeError.value = Strings.tr("No sabemos desde dónde sales. Enciende la ubicación o elige el origen.")
            } else {
                routeOrigin.value = GeocodeResult("current", Strings.tr("Mi ubicación"), null, location.latitude, location.longitude, null)
                calculateRoute()
            }
        }
        return
    }
    val origin = routeOrigin.value
    val via = routeStops.value.map { GeoPoint(it.lat, it.lng) }
    routeLoading.value = true
    routeError.value = null
    viewModelScope.launch {
        try {
            val vehicle = vehicleProfile.value
            val plans = ApiClient.routes(
                origin = GeoPoint(origin.lat, origin.lng),
                destination = GeoPoint(destination.lat, destination.lng),
                mode = routeMode.value,
                destinationLabel = destination.label,
                truckHeightM = vehicle.truckHeightM,
                truckWeightT = vehicle.truckWeightT,
                truckWidthM = vehicle.truckWidthM,
                truckLengthM = vehicle.truckLengthM,
                via = via,
                avoid = routeAvoid.value,
                alternates = 2,
            )
            val plan = plans.first()
            routeOptions.value = plans
            route.value = plan
            map()?.setRoute(plan)
            map()?.fitRoute(plan)
            screen.value = AppScreen.Map
        } catch (e: ApiException) {
            routeError.value = e.message ?: Strings.tr("No pudimos calcular la ruta.")
        } catch (_: Exception) {
            routeError.value = Strings.tr("No pudimos calcular la ruta.")
        } finally {
            routeLoading.value = false
        }
    }
}

fun NortiaViewModel.clearRoute() {
    recalcJob?.cancel()
    recalcJob = null
    route.value = null
    routeOptions.value = emptyList()
    routeError.value = null
    routeStops.value = emptyList()
    map()?.setRoute(null)
}

fun NortiaViewModel.startNavigation() {
    if (route.value == null) return
    screen.value = AppScreen.Navigation
}

fun NortiaViewModel.recalculateRoute(from: GeoPoint, stops: List<GeoPoint>, onDone: () -> Unit = {}) {
    val current = route.value ?: return onDone()
    recalcJob?.cancel()
    recalcJob = viewModelScope.launch {
        try {
            val vehicle = vehicleProfile.value
            val plan = ApiClient.routes(
                origin = from,
                destination = GeoPoint(current.destinationLat, current.destinationLng),
                mode = current.mode,
                destinationLabel = current.destination,
                truckHeightM = vehicle.truckHeightM,
                truckWeightT = vehicle.truckWeightT,
                truckWidthM = vehicle.truckWidthM,
                truckLengthM = vehicle.truckLengthM,
                via = stops,
                avoid = current.avoid,
            ).first()
            // Si terminó la navegación o eligió otra ruta mientras tanto, no la revive.
            if (route.value === current) {
                route.value = plan
                routeOptions.value = emptyList()
                map()?.setRoute(plan)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            if (route.value === current) say("No pudimos recalcular la ruta. Lo intentaremos de nuevo.")
        } finally {
            onDone()
        }
    }
}

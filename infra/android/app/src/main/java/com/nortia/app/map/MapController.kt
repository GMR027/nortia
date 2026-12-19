package com.nortia.app.map

import com.nortia.app.i18n.Strings

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.nortia.app.data.BBox
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.GeocodeResult
import com.nortia.app.data.MapColorProfile
import com.nortia.app.data.MapStyleTransformer
import com.nortia.app.data.MarkerAssets
import com.nortia.app.data.MarkerSettings
import com.nortia.app.data.MarkerSizing
import com.nortia.app.data.Poi
import com.nortia.app.data.PoiCategory
import com.nortia.app.data.PoiIcons
import com.nortia.app.data.PoiMarkerColors
import com.nortia.app.data.RoutePlan
import com.nortia.app.data.SavedPlace
import org.json.JSONArray
import org.json.JSONObject
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.Style
import org.maplibre.android.style.layers.CircleLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.layers.SymbolLayer
import org.maplibre.android.style.expressions.Expression
import org.maplibre.android.style.sources.GeoJsonSource

/**
 * Capa de control sobre MapLibre Native. Mantiene las fuentes GeoJSON de la app
 * (usuario, búsqueda, POIs, lugares guardados y ruta) sincronizadas con el estilo.
 */
class MapController(
    private val context: Context,
    val map: MapLibreMap,
    var onMapClick: (GeoPoint) -> Unit = {},
    var onPoiClick: (Poi) -> Unit = {},
    var onCameraIdle: (BBox) -> Unit = {},
) {
    private var styleLoaded = false
    private var loadedStyleKey: String? = null
    private var desiredStyleKey: String? = null
    private var routeColorOverride: Int? = null
    private var poiMarkerColors: PoiMarkerColors = PoiMarkerColors()

    private var userLocation: GeoPoint? = null
    private var userHeading: Double? = null
    private var selectedPoint: GeoPoint? = null
    private var searchResult: GeocodeResult? = null
    private var pois: List<Poi> = emptyList()
    private var poiIconsBySlug: Map<String, String> = emptyMap()
    private var savedPlaces: List<SavedPlace> = emptyList()
    private var route: RoutePlan? = null
    private var routePolyline: RoutePolyline? = null
    private var markerSettings = MarkerSettings()
    private var markerLocalFile: String? = null
    private var mapMarkerSize: Float = 1f
    private var immersive3D: Boolean = false
    private var reduceMotion: Boolean = false
    private val markerIconId = "nortia-user-marker"
    private var markerKey: String? = null

    private val sourceIds = listOf(
        "nortia-user-source",
        "nortia-selected-source",
        "nortia-search-source",
        "nortia-pois-source",
        "nortia-saved-source",
        "nortia-route-source",
        "nortia-route-flow-source",
    )

    private val routeFlowHandler = Handler(Looper.getMainLooper())
    private var routeFlowRunning = false
    private var routeFlowStartMs = 0L
    private val routeFlowTick = object : Runnable {
        override fun run() {
            if (!routeFlowRunning) return
            renderRouteFlowFrame()
            routeFlowHandler.postDelayed(this, RouteLineStyle.FRAME_MS)
        }
    }

    init {
        map.uiSettings.setCompassEnabled(false)
        map.uiSettings.setLogoEnabled(false)
        map.uiSettings.setAttributionEnabled(false)
        map.uiSettings.setTiltGesturesEnabled(true)
        map.uiSettings.setRotateGesturesEnabled(true)
        map.addOnMapClickListener { latLng ->
            val point = map.projection.toScreenLocation(latLng)
            val features = try {
                map.queryRenderedFeatures(point, "nortia-pois-layer")
            } catch (_: Exception) {
                emptyList()
            }
            val feature = features.firstOrNull()
            if (feature != null) {
                val props = feature.properties()
                val lat = props?.get("lat")?.asDouble ?: latLng.latitude
                val lng = props?.get("lng")?.asDouble ?: latLng.longitude
                onPoiClick(
                    Poi(
                        id = props?.get("poiId")?.asString ?: "",
                        name = props?.get("name")?.asString ?: Strings.tr("Lugar"),
                        lat = lat,
                        lng = lng,
                        category = props?.get("category")?.asString ?: "",
                        address = props?.get("address")?.asString,
                    ),
                )
            } else {
                onMapClick(GeoPoint(latLng.latitude, latLng.longitude))
            }
            true
        }
        map.addOnCameraIdleListener {
            val bounds = visibleBounds()
            if (bounds != null) onCameraIdle(bounds)
            if (reduceMotion) renderRouteFlowFrame(phasePxOverride = 0f)
        }
    }

    private fun styleKey(name: String, profile: MapColorProfile?): String {
        if (profile == null) return name
        val tokens = profile.tokens.toSortedMap().entries.joinToString(",") { "${it.key}=${it.value}" }
        return "$name|${profile.id}|${profile.baseStyle}|$tokens"
    }

    fun setStyle(name: String, profile: MapColorProfile? = null) {
        val activeProfile = if (name == "satellite") null else profile
        val key = styleKey(name, activeProfile)
        if (desiredStyleKey == key && loadedStyleKey == key && styleLoaded) return
        stopRouteFlow()
        desiredStyleKey = key
        val baseJson = try {
            context.assets.open("styles/$name.json").bufferedReader().use { it.readText() }
        } catch (_: Exception) {
            context.assets.open("styles/mercedes2013.json").bufferedReader().use { it.readText() }
        }
        val json = MapStyleTransformer.apply(baseJson, activeProfile)
        poiMarkerColors = PoiMarkerColors.fromProfile(activeProfile)
        routeColorOverride = activeProfile?.routeColorOverride()?.let { raw ->
            try {
                Color.parseColor(raw)
            } catch (_: Exception) {
                null
            }
        }
        styleLoaded = false
        map.setStyle(Style.Builder().fromJson(json)) { style ->
            loadedStyleKey = key
            styleLoaded = true
            setup(style)
            applyAll(style)
        }
    }

    private fun routeCoreColor(): Int = routeColorOverride ?: Color.parseColor(RouteLineStyle.CORE_COLOR)

    private fun setup(style: Style) {
        for (id in sourceIds) {
            if (style.getSource(id) == null) {
                style.addSource(GeoJsonSource(id, emptyCollection()))
            }
        }

        val savedLayer = CircleLayer("nortia-saved-layer", "nortia-saved-source").withProperties(
            PropertyFactory.circleRadius(MarkerSizing.savedPlaceRadius(mapMarkerSize)),
            PropertyFactory.circleColor(Color.parseColor("#2F9E6F")),
            PropertyFactory.circleStrokeWidth(2f),
            PropertyFactory.circleStrokeColor(Color.parseColor("#F4F1E8")),
        )
        ensurePoiImages(style)
        val poisLayer = SymbolLayer("nortia-pois-layer", "nortia-pois-source").withProperties(
            PropertyFactory.iconImage(poiIconExpression()),
            PropertyFactory.iconSize(poiIconSize()),
            PropertyFactory.iconAllowOverlap(true),
            PropertyFactory.iconIgnorePlacement(true),
            PropertyFactory.iconAnchor(Property.ICON_ANCHOR_CENTER),
            PropertyFactory.iconRotationAlignment(Property.ICON_ROTATION_ALIGNMENT_VIEWPORT),
        )
        val routeHalo = LineLayer("nortia-route-halo", "nortia-route-source").withProperties(
            PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
            PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND),
            PropertyFactory.lineWidth(RouteLineStyle.HALO_WIDTH),
            PropertyFactory.lineColor(Color.parseColor(RouteLineStyle.HALO_COLOR)),
            PropertyFactory.lineOpacity(RouteLineStyle.HALO_OPACITY),
        )
        val routeCasing = LineLayer("nortia-route-casing", "nortia-route-source").withProperties(
            PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
            PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND),
            PropertyFactory.lineWidth(RouteLineStyle.CASING_WIDTH),
            PropertyFactory.lineColor(Color.parseColor(RouteLineStyle.CASING_COLOR)),
            PropertyFactory.lineOpacity(RouteLineStyle.CASING_OPACITY),
        )
        val routeLine = LineLayer("nortia-route-line", "nortia-route-source").withProperties(
            PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
            PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND),
            PropertyFactory.lineWidth(RouteLineStyle.CORE_WIDTH),
            PropertyFactory.lineColor(routeCoreColor()),
        )
        val routeFlow = LineLayer("nortia-route-flow-layer", "nortia-route-flow-source").withProperties(
            PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
            PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND),
            PropertyFactory.lineWidth(RouteLineStyle.FLOW_WIDTH),
            PropertyFactory.lineColor(Color.parseColor(RouteLineStyle.FLOW_COLOR)),
            PropertyFactory.lineOpacity(RouteLineStyle.FLOW_OPACITY),
        )
        val selectedLayer = CircleLayer("nortia-selected-layer", "nortia-selected-source").withProperties(
            PropertyFactory.circleRadius(8f),
            PropertyFactory.circleColor(Color.parseColor("#F2C200")),
            PropertyFactory.circleStrokeWidth(3f),
            PropertyFactory.circleStrokeColor(Color.parseColor("#FFFFFF")),
        )
        val searchLayer = CircleLayer("nortia-search-layer", "nortia-search-source").withProperties(
            PropertyFactory.circleRadius(9f),
            PropertyFactory.circleColor(Color.parseColor("#9CC4FF")),
            PropertyFactory.circleStrokeWidth(3f),
            PropertyFactory.circleStrokeColor(Color.parseColor("#0B1A2B")),
        )
        val userLayer = CircleLayer("nortia-user-layer", "nortia-user-source").withProperties(
            PropertyFactory.circleRadius(5f),
            PropertyFactory.circleColor(Color.parseColor("#9CC4FF")),
            PropertyFactory.circleStrokeWidth(3f),
            PropertyFactory.circleStrokeColor(Color.parseColor("#FFFFFF")),
            PropertyFactory.circleOpacity(0.75f),
        )
        val userSymbol = SymbolLayer("nortia-user-symbol-layer", "nortia-user-source").withProperties(
            PropertyFactory.iconAllowOverlap(true),
            PropertyFactory.iconIgnorePlacement(true),
            PropertyFactory.iconImage(markerIconId),
            PropertyFactory.iconSize(markerIconSize()),
            PropertyFactory.iconAnchor(markerAnchor()),
            PropertyFactory.iconRotationAlignment(
                if (markerSettings.rotation) Property.ICON_ROTATION_ALIGNMENT_MAP else Property.ICON_ROTATION_ALIGNMENT_VIEWPORT,
            ),
            PropertyFactory.iconRotate(markerIconRotate()),
        )
        for (layer in listOf(savedLayer, poisLayer, routeHalo, routeCasing, routeLine, routeFlow, selectedLayer, searchLayer, userLayer, userSymbol)) {
            if (style.getLayer(layer.id) == null) style.addLayer(layer)
        }
        applyMarker(style)
        applyPoiSettings(style)
    }

    private fun poiIconExpression(): Expression =
        Expression.concat(Expression.literal("nortia-poi-"), Expression.get("icon"))

    private fun poiIconSize(): Float = MarkerSizing.poiIconSize(mapMarkerSize)

    private fun ensurePoiImages(style: Style) {
        for (name in PoiIcons.iconNames) {
            val id = "nortia-poi-$name"
            if (style.getImage(id) != null) continue
            val bitmap = PoiIcons.loadMarkerBitmap(context, name, poiMarkerColors) ?: continue
            try {
                style.addImage(id, bitmap)
            } catch (_: Exception) {
            }
        }
    }

    private fun applyPoiSettings(style: Style) {
        try {
            (style.getLayer("nortia-pois-layer") as? SymbolLayer)?.withProperties(
                PropertyFactory.iconImage(poiIconExpression()),
                PropertyFactory.iconSize(poiIconSize()),
            )
        } catch (_: Exception) {
        }
        try {
            (style.getLayer("nortia-saved-layer") as? CircleLayer)?.withProperties(
                PropertyFactory.circleRadius(MarkerSizing.savedPlaceRadius(mapMarkerSize)),
                PropertyFactory.circleStrokeWidth(2f),
            )
        } catch (_: Exception) {
        }
    }

    private fun markerIconSize(): Float =
        MarkerSizing.vehicleMarkerIconSize(markerSettings.scale)

    private fun markerAnchor(): String = when (markerSettings.anchor) {
        "top" -> Property.ICON_ANCHOR_TOP
        "bottom" -> Property.ICON_ANCHOR_BOTTOM
        else -> Property.ICON_ANCHOR_CENTER
    }

    /**
     * Con alineación al mapa, `icon-rotate` es el rumbo geográfico (grados
     * horarios desde el norte). MapLibre ya compensa el giro de la cámara, por
     * eso el marcador queda alineado con la calle y con la dirección de avance.
     */
    private fun markerIconRotate(): Float =
        if (markerSettings.rotation) ((userHeading ?: 0.0) % 360.0).toFloat() else 0f

    private fun applyMarker(style: Style) {
        val key = "${markerSettings.preset}|${markerLocalFile.orEmpty()}"
        if (markerKey != key) {
            val bitmap: Bitmap? = MarkerAssets.loadBitmap(context, markerSettings.preset, markerLocalFile)
            if (bitmap != null) {
                try {
                    style.removeImage(markerIconId)
                } catch (_: Exception) {
                }
                try {
                    style.addImage(markerIconId, bitmap)
                    markerKey = key
                } catch (_: Exception) {
                }
            }
        }
        try {
            (style.getLayer("nortia-user-symbol-layer") as? SymbolLayer)?.withProperties(
                PropertyFactory.iconImage(markerIconId),
                PropertyFactory.iconSize(markerIconSize()),
                PropertyFactory.iconAnchor(markerAnchor()),
                PropertyFactory.iconRotationAlignment(
                    if (markerSettings.rotation) Property.ICON_ROTATION_ALIGNMENT_MAP else Property.ICON_ROTATION_ALIGNMENT_VIEWPORT,
                ),
                PropertyFactory.iconRotate(markerIconRotate()),
            )
        } catch (_: Exception) {
        }
    }

    private fun applyAll(style: Style) {
        applyMarker(style)
        applyPoiSettings(style)
        updateSource(style, "nortia-user-source", userLocation?.let { pointsCollection(listOf(it to JSONObject())) } ?: emptyCollection())
        updateSource(style, "nortia-selected-source", selectedPoint?.let { pointsCollection(listOf(it to JSONObject())) } ?: emptyCollection())
        updateSource(
            style,
            "nortia-search-source",
            searchResult?.let { pointsCollection(listOf(GeoPoint(it.lat, it.lng) to JSONObject().put("label", it.label))) } ?: emptyCollection(),
        )
        updatePoiSource(style)
        updateSavedSource(style)
        updateRouteSource(style)
    }

    private fun updateSource(style: Style, id: String, json: String) {
        (style.getSource(id) as? GeoJsonSource)?.setGeoJson(json)
    }

    private fun updatePoiSource(style: Style) {
        val features = JSONArray()
        for (poi in pois) {
            val props = JSONObject()
                .put("poiId", poi.id)
                .put("name", poi.name)
                .put("category", poi.category)
                .put("icon", PoiIcons.normalize(poiIconsBySlug[poi.category]))
                .put("address", poi.address ?: "")
                .put("lat", poi.lat)
                .put("lng", poi.lng)
            features.put(
                JSONObject()
                    .put("type", "Feature")
                    .put("geometry", JSONObject().put("type", "Point").put("coordinates", JSONArray().put(poi.lng).put(poi.lat)))
                    .put("properties", props),
            )
        }
        updateSource(style, "nortia-pois-source", featureCollection(features))
    }

    private fun updateSavedSource(style: Style) {
        val features = JSONArray()
        for (place in savedPlaces) {
            features.put(
                JSONObject()
                    .put("type", "Feature")
                    .put("geometry", JSONObject().put("type", "Point").put("coordinates", JSONArray().put(place.longitude).put(place.latitude)))
                    .put("properties", JSONObject().put("name", place.name).put("placeId", place.id)),
            )
        }
        updateSource(style, "nortia-saved-source", featureCollection(features))
    }

    private fun updateRouteSource(style: Style) {
        val current = route
        val polyline = routePolyline
        if (current == null || polyline == null || current.coordinates.size < 2) {
            updateSource(style, "nortia-route-source", emptyCollection())
            updateSource(style, "nortia-route-flow-source", emptyCollection())
            stopRouteFlow()
            return
        }
        val coords = JSONArray()
        for (point in current.coordinates) {
            coords.put(JSONArray().put(point.lng).put(point.lat))
        }
        val feature = JSONObject()
            .put("type", "Feature")
            .put(
                "geometry",
                JSONObject().put("type", "LineString").put("coordinates", coords),
            )
            .put("properties", JSONObject().put("mode", current.mode))
        updateSource(style, "nortia-route-source", featureCollection(JSONArray().put(feature)))
        applyRouteLayerStyle(style)
        if (reduceMotion) {
            stopRouteFlow()
            renderRouteFlowFrame(phasePxOverride = 0f)
        } else {
            startRouteFlow()
        }
    }

    private fun applyRouteLayerStyle(style: Style) {
        val halo = style.getLayer("nortia-route-halo") as? LineLayer
        halo?.withProperties(
            PropertyFactory.lineWidth(RouteLineStyle.HALO_WIDTH),
            PropertyFactory.lineColor(Color.parseColor(RouteLineStyle.HALO_COLOR)),
            PropertyFactory.lineOpacity(RouteLineStyle.HALO_OPACITY),
        )
        val casing = style.getLayer("nortia-route-casing") as? LineLayer
        casing?.withProperties(
            PropertyFactory.lineWidth(RouteLineStyle.CASING_WIDTH),
            PropertyFactory.lineColor(Color.parseColor(RouteLineStyle.CASING_COLOR)),
            PropertyFactory.lineOpacity(RouteLineStyle.CASING_OPACITY),
        )
        val core = style.getLayer("nortia-route-line") as? LineLayer
        core?.withProperties(
            PropertyFactory.lineWidth(RouteLineStyle.CORE_WIDTH),
            PropertyFactory.lineColor(routeCoreColor()),
        )
        val flow = style.getLayer("nortia-route-flow-layer") as? LineLayer
        flow?.withProperties(
            PropertyFactory.lineWidth(RouteLineStyle.FLOW_WIDTH),
            PropertyFactory.lineColor(Color.parseColor(RouteLineStyle.FLOW_COLOR)),
            PropertyFactory.lineOpacity(RouteLineStyle.FLOW_OPACITY),
        )
    }

    private fun startRouteFlow() {
        if (reduceMotion || routePolyline == null || !styleLoaded) return
        if (routeFlowRunning) return
        routeFlowRunning = true
        routeFlowStartMs = SystemClock.uptimeMillis()
        routeFlowHandler.removeCallbacks(routeFlowTick)
        routeFlowHandler.post(routeFlowTick)
    }

    private fun stopRouteFlow() {
        routeFlowRunning = false
        routeFlowHandler.removeCallbacks(routeFlowTick)
    }

    private fun renderRouteFlowFrame(phasePxOverride: Float? = null) {
        if (!styleLoaded) return
        val style = map.style ?: return
        val polyline = routePolyline ?: return
        val source = style.getSource("nortia-route-flow-source") as? GeoJsonSource ?: return
        val camera = try {
            map.cameraPosition
        } catch (_: Exception) {
            return
        }
        val target = camera.target ?: return
        val metersPerPixel = RouteLineStyle.metersPerScreenPixel(camera.zoom, target.latitude)
        if (!metersPerPixel.isFinite() || metersPerPixel <= 0.0) return
        val phasePx = phasePxOverride ?: RouteLineStyle.phasePixels(
            SystemClock.uptimeMillis() - routeFlowStartMs,
        )
        val json = buildRouteDashGeoJson(
            polyline = polyline,
            phaseMeters = phasePx * metersPerPixel,
            dashMeters = RouteLineStyle.DASH_LENGTH_PX * metersPerPixel,
            gapMeters = RouteLineStyle.DASH_GAP_PX * metersPerPixel,
            bounds = visibleBounds(),
        )
        try {
            source.setGeoJson(json)
        } catch (_: Exception) {
        }
    }

    private fun applyStyle() {
        if (!styleLoaded) return
        val style = map.style ?: return
        applyAll(style)
    }

    fun setUserLocation(point: GeoPoint?, heading: Double? = null) {
        if (point == null) {
            userLocation = null
            userHeading = null
        } else {
            userLocation = point
            if (heading != null && heading.isFinite()) {
                userHeading = ((heading % 360.0) + 360.0) % 360.0
            }
        }
        applyStyle()
    }

    fun setSelectedPoint(point: GeoPoint?) {
        selectedPoint = point
        applyStyle()
    }

    fun setSearchResult(result: GeocodeResult?) {
        searchResult = result
        applyStyle()
    }

    fun setPois(list: List<Poi>, categories: List<PoiCategory>? = null) {
        if (categories != null) {
            poiIconsBySlug = categories.associate { it.slug to PoiIcons.normalize(it.icon) }
        }
        pois = list
        applyStyle()
    }

    fun setSavedPlaces(list: List<SavedPlace>) {
        savedPlaces = list
        applyStyle()
    }

    fun setRoute(plan: RoutePlan?) {
        route = plan
        routePolyline = plan?.coordinates?.takeIf { it.size >= 2 }?.let(::RoutePolyline)
        if (plan == null) stopRouteFlow()
        applyStyle()
    }

    fun setMarkerSettings(settings: MarkerSettings, localFile: String?, mapSize: Float) {
        markerSettings = settings
        markerLocalFile = localFile
        mapMarkerSize = mapSize
        applyStyle()
    }

    fun setMap3DImmersive(enabled: Boolean) {
        immersive3D = enabled
    }

    fun setReduceMotion(enabled: Boolean) {
        reduceMotion = enabled
        if (enabled) {
            stopRouteFlow()
            renderRouteFlowFrame(phasePxOverride = 0f)
        } else {
            startRouteFlow()
        }
    }

    fun destroy() {
        stopRouteFlow()
        route = null
        routePolyline = null
    }

    private fun duration(ms: Int): Int = if (reduceMotion) 0 else ms

    fun setTilt(enabled: Boolean) {
        map.animateCamera(
            CameraUpdateFactory.tiltTo(if (enabled) (if (immersive3D) 65.0 else 55.0) else 0.0),
            duration(500),
        )
    }

    fun set3D(enabled: Boolean) = setTilt(enabled)

    fun followLocation(point: GeoPoint, bearing: Double, tilt: Boolean) {
        val position = org.maplibre.android.camera.CameraPosition.Builder()
            .target(LatLng(point.lat, point.lng))
            .zoom(if (immersive3D) 17.0 else 16.5)
            .bearing(bearing)
            .tilt(if (tilt) (if (immersive3D) 60.0 else 50.0) else 0.0)
            .build()
        map.animateCamera(CameraUpdateFactory.newCameraPosition(position), duration(750))
    }

    fun moveTo(point: GeoPoint, zoom: Double = 14.0) {
        map.animateCamera(
            CameraUpdateFactory.newLatLngZoom(LatLng(point.lat, point.lng), zoom),
            duration(700),
        )
    }

    fun centerOnUser(point: GeoPoint) {
        map.animateCamera(CameraUpdateFactory.newLatLngZoom(LatLng(point.lat, point.lng), 14.5), duration(650))
    }

    fun fitRoute(plan: RoutePlan) {
        if (plan.coordinates.size < 2) return
        val builder = LatLngBounds.Builder()
        for (p in plan.coordinates) builder.include(LatLng(p.lat, p.lng))
        try {
            map.animateCamera(CameraUpdateFactory.newLatLngBounds(builder.build(), 150), duration(800))
        } catch (_: Exception) {
        }
    }

    fun zoomIn() {
        map.animateCamera(CameraUpdateFactory.zoomBy(1.0), duration(250))
    }

    fun zoomOut() {
        map.animateCamera(CameraUpdateFactory.zoomBy(-1.0), duration(250))
    }

    fun visibleBounds(): BBox? {
        return try {
            val bounds = map.projection.visibleRegion.latLngBounds
            val west = bounds.longitudeWest
            val south = bounds.latitudeSouth
            val east = bounds.longitudeEast
            val north = bounds.latitudeNorth
            if (!west.isFinite() || !south.isFinite() || !east.isFinite() || !north.isFinite()) null
            else BBox(west, south, east, north)
        } catch (_: Exception) {
            null
        }
    }

    private fun emptyCollection(): String = featureCollection(JSONArray())

    private fun featureCollection(features: JSONArray): String =
        JSONObject().put("type", "FeatureCollection").put("features", features).toString()

    private fun pointsCollection(points: List<Pair<GeoPoint, JSONObject>>): String {
        val features = JSONArray()
        for ((point, props) in points) {
            features.put(
                JSONObject()
                    .put("type", "Feature")
                    .put("geometry", JSONObject().put("type", "Point").put("coordinates", JSONArray().put(point.lng).put(point.lat)))
                    .put("properties", props),
            )
        }
        return featureCollection(features)
    }
}

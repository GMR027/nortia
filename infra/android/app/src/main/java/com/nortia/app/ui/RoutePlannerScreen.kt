package com.nortia.app.ui

import android.Manifest
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.calculateRoute
import com.nortia.app.choosePlannerResult
import com.nortia.app.clearRouteDestination
import com.nortia.app.editPlannerField
import com.nortia.app.go
import com.nortia.app.loadTracks
import com.nortia.app.onPlannerQueryChange
import com.nortia.app.openTrackAsRoute
import com.nortia.app.removeRouteStop
import com.nortia.app.setRouteAvoid
import com.nortia.app.setRouteMode
import com.nortia.app.setRouteOrigin
import com.nortia.app.showMessage
import com.nortia.app.PlannerField
import com.nortia.app.data.GeocodeResult
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.formatDistance
import com.nortia.app.data.trackPoints
import com.nortia.app.ui.theme.Amber

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RoutePlannerScreen(vm: NortiaViewModel) {
    val destination by vm.routeDestination.collectAsState()
    val origin by vm.routeOrigin.collectAsState()
    val query by vm.plannerQuery.collectAsState()
    val results by vm.plannerResults.collectAsState()
    val searching by vm.plannerSearchLoading.collectAsState()
    val searchError by vm.plannerSearchError.collectAsState()
    val loading by vm.routeLoading.collectAsState()
    val error by vm.routeError.collectAsState()
    val mode by vm.routeMode.collectAsState()
    val userLocation by vm.userLocation.collectAsState()
    val routeStops by vm.routeStops.collectAsState()
    val tracks by vm.tracks.collectAsState()
    val field by vm.plannerField.collectAsState()
    val avoid by vm.routeAvoid.collectAsState()
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    var awaitingLocation by remember { mutableStateOf(false) }
    var suppressInput by remember { mutableStateOf(false) }
    BackHandler { vm.go(AppScreen.Map) }

    LaunchedEffect(Unit) {
        if (vm.tracks.value.isEmpty()) vm.loadTracks()
    }

    LaunchedEffect(suppressInput) {
        if (suppressInput) {
            delay(350)
            suppressInput = false
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { result ->
        if (result.values.any { it }) {
            awaitingLocation = true
            vm.requestLocation(center = false)
        } else {
            vm.showMessage(com.nortia.app.i18n.Strings.tr("Sin permiso de ubicación usaremos el centro del mapa."))
        }
    }

    LaunchedEffect(userLocation, awaitingLocation) {
        if (awaitingLocation) {
            val loc = userLocation
            if (loc != null) {
                vm.setRouteOrigin(GeocodeResult("current", com.nortia.app.i18n.Strings.tr("Mi ubicación"), null, loc.lat, loc.lng, null))
                awaitingLocation = false
            }
        }
    }

    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding(),
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .statusBarsPadding()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = { vm.go(AppScreen.Map) }) {
                    Icon(Icons.Default.ArrowBack, contentDescription = tr("Volver"))
                }
                Text(tr("Planifica tu ruta"),
                    style = MaterialTheme.typography.titleLarge,
                    modifier = Modifier.weight(1f),
                )
            }
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
            ) {
                val pickerTracks = remember(tracks) {
                    tracks.filter { trackPoints(it).size >= 2 }
                        .sortedByDescending { it.startedAt }
                        .take(5)
                }
                if (pickerTracks.isNotEmpty()) {
                    Surface(
                        modifier = Modifier.fillMaxWidth().padding(bottom = 12.dp),
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    ) {
                        Column(Modifier.padding(12.dp)) {
                            Text(tr("Usar un recorrido"), style = MaterialTheme.typography.titleMedium)
                            Text(
                                tr("Rellena las paradas con el inicio, los puntos marcados y el fin de un recorrido."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(8.dp))
                            pickerTracks.forEach { track ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable { vm.openTrackAsRoute(track, autoCalculate = false) }
                                        .padding(vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(Modifier.weight(1f)) {
                                        Text(track.name, fontWeight = FontWeight.SemiBold, maxLines = 1)
                                        Text(
                                            "${formatDistance(track.distanceM)} · ${track.waypoints.size} pts",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    Text(
                                        tr("Usar recorrido"),
                                        style = MaterialTheme.typography.labelLarge,
                                        color = MaterialTheme.colorScheme.primary,
                                    )
                                }
                                HorizontalDivider()
                            }
                        }
                    }
                }
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                ) {
                    Column(Modifier.padding(12.dp)) {
                        Text(tr("Origen"), style = MaterialTheme.typography.labelLarge)
                        Text(tr(origin.label), fontWeight = FontWeight.SemiBold)
                        if (origin.id != "current" && origin.id != "unknown") {
                            Text(
                                String.format(java.util.Locale.US, "%.5f, %.5f", origin.lat, origin.lng),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Spacer(Modifier.height(6.dp))
                        OutlinedButton(
                            onClick = {
                                if (LocationHelper.hasPermission(vm.getApplication())) {
                                    awaitingLocation = true
                                    vm.requestLocation(center = false)
                                } else {
                                    permissionLauncher.launch(
                                        arrayOf(
                                            Manifest.permission.ACCESS_FINE_LOCATION,
                                            Manifest.permission.ACCESS_COARSE_LOCATION,
                                        ),
                                    )
                                }
                            },
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Text(tr("Usar mi ubicación"))
                        }
                        TextButton(onClick = { vm.editPlannerField(PlannerField.ORIGIN) }) {
                            Text(tr("Buscar otro origen"))
                        }
                    }
                }

                if (routeStops.isNotEmpty()) {
                    Spacer(Modifier.height(12.dp))
                    Text(tr("Paradas"), style = MaterialTheme.typography.titleMedium)
                    routeStops.forEachIndexed { index, stop ->
                        Spacer(Modifier.height(8.dp))
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        trf("Parada {0}", index + 1),
                                        style = MaterialTheme.typography.labelLarge,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                    Text(tr(stop.label), fontWeight = FontWeight.SemiBold)
                                    stop.detail?.let {
                                        Text(
                                            it,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                                TextButton(onClick = { vm.removeRouteStop(index) }) {
                                    Text(tr("Quitar"))
                                }
                            }
                        }
                    }
                }

                if (routeStops.size < vm.maxRouteStops) {
                    TextButton(onClick = { vm.editPlannerField(PlannerField.STOP) }) {
                        Text(tr("Añadir parada"))
                    }
                }

                Spacer(Modifier.height(12.dp))
                OutlinedTextField(
                    value = query,
                    onValueChange = {
                        if (suppressInput) return@OutlinedTextField
                        vm.onPlannerQueryChange(it)
                        val selected = destination
                        if (field == PlannerField.DESTINATION && selected != null && it.trim() != selected.label) {
                            vm.clearRouteDestination()
                        }
                    },
                    label = {
                        Text(
                            tr(
                                when (field) {
                                    PlannerField.ORIGIN -> "Buscar Origen"
                                    PlannerField.STOP -> "Buscar Parada"
                                    PlannerField.DESTINATION -> "Buscar Destino"
                                },
                            ),
                        )
                    },
                    placeholder = { Text(tr("Ej. Malecón, La Paz")) },
                    singleLine = true,
                    leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
                    trailingIcon = {
                        if (searching) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                    },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                )
                if (field != PlannerField.DESTINATION) {
                    TextButton(onClick = { vm.editPlannerField(PlannerField.DESTINATION) }) {
                        Text(tr("Cancelar"))
                    }
                }
                searchError?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 6.dp))
                }
                val showSuggestions = results.isNotEmpty() &&
                    (field != PlannerField.DESTINATION || destination == null || query.trim() != destination?.label?.trim())
                if (showSuggestions) {
                    Surface(
                        modifier = Modifier.fillMaxWidth().padding(top = 6.dp),
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerHigh,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    ) {
                        Column {
                            results.forEachIndexed { index, result ->
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            suppressInput = true
                                            focusManager.clearFocus()
                                            keyboardController?.hide()
                                            vm.choosePlannerResult(result)
                                        }
                                        .padding(horizontal = 12.dp, vertical = 9.dp),
                                ) {
                                    Text(result.label, fontWeight = FontWeight.SemiBold)
                                    result.detail?.let {
                                        Text(
                                            it,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                                if (index != results.lastIndex) HorizontalDivider()
                            }
                        }
                    }
                }
                destination?.let { dest ->
                    Surface(
                        modifier = Modifier.fillMaxWidth().padding(top = 10.dp),
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.55f)),
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Icon(Icons.Default.Place, contentDescription = null, tint = Amber)
                            Spacer(Modifier.width(8.dp))
                            Column(Modifier.weight(1f)) {
                                Text(tr("Destino"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(dest.label, fontWeight = FontWeight.SemiBold)
                                dest.detail?.let {
                                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            Icon(Icons.Default.Check, contentDescription = tr("Seleccionado"), tint = Amber)
                        }
                    }
                }

                Spacer(Modifier.height(14.dp))
                Text(tr("¿Cómo moverte?"), style = MaterialTheme.typography.titleMedium)
                val modes = listOf(
                    "walk" to tr("Caminar"),
                    "bike" to tr("Bici"),
                    "car" to tr("Auto"),
                    "truck" to tr("Camión"),
                    "ebike" to tr("Ebici"),
                )
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState())
                        .padding(vertical = 4.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    modes.forEach { (id, label) ->
                        FilterChip(
                            selected = mode == id,
                            onClick = { vm.setRouteMode(id) },
                            label = { Text(label) },
                        )
                    }
                }
                if (mode == "car" || mode == "truck") {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        FilterChip(
                            selected = avoid.tolls,
                            onClick = { vm.setRouteAvoid(avoid.copy(tolls = !avoid.tolls)) },
                            label = { Text(tr("Evitar peajes")) },
                        )
                        FilterChip(
                            selected = avoid.highways,
                            onClick = { vm.setRouteAvoid(avoid.copy(highways = !avoid.highways)) },
                            label = { Text(tr("Evitar autopistas")) },
                        )
                        FilterChip(
                            selected = avoid.ferries,
                            onClick = { vm.setRouteAvoid(avoid.copy(ferries = !avoid.ferries)) },
                            label = { Text(tr("Evitar ferris")) },
                        )
                    }
                }
                if (mode == "truck" || mode == "ebike") {
                    TextButton(onClick = { vm.go(AppScreen.SettingsVehicle) }) {
                        Text(
                            tr(if (mode == "truck") "Configurar medidas del camión"
                            else "Configurar autonomía de la ebici"),
                        )
                    }
                }
                Spacer(Modifier.height(8.dp))
                error?.let {
                    Surface(
                        modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.error.copy(alpha = 0.14f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.4f)),
                    ) {
                        Text(
                            it,
                            color = MaterialTheme.colorScheme.error,
                            modifier = Modifier.padding(12.dp),
                        )
                    }
                }
                Button(
                    onClick = { vm.calculateRoute() },
                    enabled = !loading && destination != null,
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    if (loading) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text(tr("Calculando ruta…"))
                    } else {
                        Text(tr("Calcular ruta"))
                    }
                }
                Text(tr("Las rutas están disponibles en las regiones cubiertas de Nortia."),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(top = 8.dp, bottom = 24.dp),
                )
            }
        }
    }
}

package com.nortia.app.ui

import android.Manifest
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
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
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.cancelRecording
import com.nortia.app.deleteTrack
import com.nortia.app.discardRecoveredRecording
import com.nortia.app.exportTrackGpx
import com.nortia.app.go
import com.nortia.app.importGpx
import com.nortia.app.loadTracks
import com.nortia.app.markWaypoint
import com.nortia.app.openRouteTo
import com.nortia.app.openTrackAsRoute
import com.nortia.app.openTrackOnMap
import com.nortia.app.pauseRecording
import com.nortia.app.removeWaypoint
import com.nortia.app.resumeRecording
import com.nortia.app.setRecordingMode
import com.nortia.app.showMessage
import com.nortia.app.startRecording
import com.nortia.app.stopRecording
import com.nortia.app.syncPendingNow
import com.nortia.app.data.LocationHelper
import com.nortia.app.data.MarkerAssets
import com.nortia.app.data.Track
import com.nortia.app.data.TrackRecorderStatus
import com.nortia.app.data.formatDistance
import com.nortia.app.data.formatDuration
import com.nortia.app.data.gpxFileName
import com.nortia.app.data.trackPoints
import com.nortia.app.data.trackRouteStops
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

private fun trackModeLabel(mode: String): String = when (mode) {
    "walk" -> Strings.tr("Caminar")
    "bike" -> Strings.tr("Bici")
    "car" -> Strings.tr("Auto")
    "truck" -> Strings.tr("Camión")
    "ebike" -> Strings.tr("Ebici")
    else -> mode
}

private fun formatTrackDate(value: String?): String {
    if (value.isNullOrBlank()) return "—"
    return try {
        OffsetDateTime.parse(value).format(DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", AppLocale.locale()))
    } catch (_: Exception) {
        try {
            java.time.Instant.parse(value).atZone(java.time.ZoneId.systemDefault())
                .format(DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", AppLocale.locale()))
        } catch (_: Exception) {
            value
        }
    }
}

private fun formatElapsedHms(seconds: Int): String {
    val h = seconds / 3600
    val m = (seconds % 3600) / 60
    val s = seconds % 60
    return if (h > 0) String.format(Locale.US, "%d:%02d:%02d", h, m, s)
    else String.format(Locale.US, "%02d:%02d", m, s)
}

private fun displayNameFromUri(context: Context, uri: Uri): String {
    try {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val value = cursor.getString(0)
                if (!value.isNullOrBlank()) return value
            }
        }
    } catch (_: Exception) {
    }
    return uri.lastPathSegment?.substringAfterLast('/') ?: "recorrido.gpx"
}

private fun readTextFromUri(context: Context, uri: Uri): String? {
    return try {
        context.contentResolver.openInputStream(uri)?.use { input ->
            input.bufferedReader(Charsets.UTF_8).readText()
        }
    } catch (_: Exception) {
        null
    }
}

@Composable
private fun TracksTopBar(title: String, onBack: () -> Unit, actions: @Composable () -> Unit = {}) {
    Row(
        modifier = Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, contentDescription = tr("Volver")) }
        Text(title, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold, modifier = Modifier.weight(1f))
        actions()
    }
}

@Composable
fun TracksScreen(vm: NortiaViewModel) {
    val tracks by vm.tracks.collectAsState()
    val loading by vm.tracksLoading.collectAsState()
    val error by vm.tracksError.collectAsState()
    val session by vm.session.collectAsState()
    val recording by vm.recordingState.collectAsState()
    val pending by vm.pendingSyncCount.collectAsState()
    val context = LocalContext.current
    var deleteTarget by remember { mutableStateOf<Track?>(null) }
    var showDiscardConfirm by remember { mutableStateOf(false) }

    val importer = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            val text = readTextFromUri(context, uri)
            if (text == null) vm.showMessage(com.nortia.app.i18n.Strings.tr("No pudimos leer el archivo GPX."))
            else vm.importGpx(text, displayNameFromUri(context, uri))
        }
    }

    LaunchedEffect(Unit) { vm.loadTracks() }

    BackHandler { vm.go(AppScreen.Settings) }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().navigationBarsPadding()) {
            TracksTopBar(
                title = tr("Recorridos"),
                onBack = { vm.go(AppScreen.Settings) },
                actions = {
                    IconButton(onClick = { vm.loadTracks() }) {
                        Icon(Icons.Default.Refresh, contentDescription = tr("Actualizar"))
                    }
                    IconButton(onClick = {
                        if (session == null) vm.go(AppScreen.Login)
                        else importer.launch(arrayOf("application/gpx+xml", "application/xml", "text/xml", "*/*"))
                    }) { Icon(Icons.Default.Add, contentDescription = tr("Importar GPX")) }
                },
            )
            if (session == null) {
                Column(
                    Modifier.fillMaxSize().padding(24.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(tr("Inicia sesión para grabar, importar y sincronizar tus recorridos."))
                    Spacer(Modifier.height(12.dp))
                    Button(onClick = { vm.go(AppScreen.Login) }) { Text(tr("Entrar")) }
                }
                return@Column
            }
            Column(
                modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                if (recording.status != TrackRecorderStatus.IDLE) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.45f)),
                    ) {
                        Column(Modifier.padding(14.dp)) {
                            Text(
                                tr(if (recording.status == TrackRecorderStatus.RECORDING) "Grabación en curso" else "Grabación en pausa"),
                                fontWeight = FontWeight.SemiBold,
                            )
                            Text(
                                trf("{0} · {1} · {2} puntos", formatDistance(recording.distanceM), formatElapsedHms(recording.elapsedS), recording.points),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(10.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Button(
                                    onClick = { vm.go(AppScreen.TrackRecord) },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr(if (recording.status == TrackRecorderStatus.RECORDING) "Ver grabación" else "Continuar")) }
                                OutlinedButton(
                                    onClick = {
                                        if (recording.status == TrackRecorderStatus.RECORDING) {
                                            vm.pauseRecording()
                                            vm.go(AppScreen.TrackRecord)
                                        } else showDiscardConfirm = true
                                    },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(12.dp),
                                ) { Text(tr(if (recording.status == TrackRecorderStatus.RECORDING) "Ver grabación" else "Descartar")) }
                            }
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = { vm.go(AppScreen.TrackRecord) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Icon(Icons.Default.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(4.dp))
                        Text(tr("Nueva grabación"))
                    }
                    OutlinedButton(
                        onClick = { importer.launch(arrayOf("application/gpx+xml", "application/xml", "text/xml", "*/*")) },
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Importar GPX")) }
                }

                if (pending > 0) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    ) {
                        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                trf("{0} elemento(s) pendientes de sincronizar", pending),
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.weight(1f),
                            )
                            TextButton(onClick = { vm.syncPendingNow() }) { Text(tr("Sincronizar")) }
                        }
                    }
                }

                if (loading && tracks.isEmpty()) {
                    Row(Modifier.padding(vertical = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(10.dp))
                        Text(tr("Cargando recorridos…"))
                    }
                }
                error?.let {
                    Text(it, color = if (it.startsWith("Sin conexión") || it.startsWith("Offline")) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall)
                }
                if (!loading && tracks.isEmpty()) {
                    Text(tr("Aún no tienes recorridos. Graba uno con el GPS o importa un archivo GPX."),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(vertical = 20.dp),
                    )
                }
                tracks.forEach { track ->
                    Surface(
                        modifier = Modifier.fillMaxWidth().clickable { vm.go(AppScreen.TrackDetail(track.id)) },
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    ) {
                        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(track.name, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    "${trackModeLabel(track.mode)} · ${formatTrackDate(track.startedAt)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Text(
                                    "${formatDistance(track.distanceM)} · ${formatDuration(track.durationS)} · +${track.ascentM.toInt()} m",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                                if (track.pending) {
                                    Text(tr(track.syncError ?: "Pendiente de sincronizar"),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.tertiary,
                                    )
                                }
                            }
                            IconButton(onClick = { deleteTarget = track }) {
                                Icon(Icons.Default.Delete, contentDescription = tr("Eliminar recorrido"))
                            }
                        }
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }

    deleteTarget?.let { track ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text(tr("¿Eliminar recorrido?")) },
            text = { Text(trf("Se eliminará “{0}” de tu cuenta y de este dispositivo.", track.name)) },
            confirmButton = {
                TextButton(onClick = {
                    vm.deleteTrack(track)
                    deleteTarget = null
                }) { Text(tr("Eliminar")) }
            },
            dismissButton = { TextButton(onClick = { deleteTarget = null }) { Text(tr("Cancelar")) } },
        )
    }
    if (showDiscardConfirm) {
        AlertDialog(
            onDismissRequest = { showDiscardConfirm = false },
            title = { Text(tr("¿Descartar recorrido recuperado?")) },
            text = { Text(tr("Se perderán los puntos grabados que aún no guardaste.")) },
            confirmButton = {
                TextButton(onClick = {
                    showDiscardConfirm = false
                    vm.discardRecoveredRecording()
                }) { Text(tr("Descartar")) }
            },
            dismissButton = { TextButton(onClick = { showDiscardConfirm = false }) { Text(tr("Cancelar")) } },
        )
    }
}

@Composable
fun TrackRecordScreen(vm: NortiaViewModel) {
    val session by vm.session.collectAsState()
    val state by vm.recordingState.collectAsState()
    val savedName by vm.recordingName.collectAsState()
    val savedMode by vm.recordingMode.collectAsState()
    val context = LocalContext.current
    var name by remember { mutableStateOf(savedName) }
    var mode by remember { mutableStateOf(savedMode.ifBlank { "walk" }) }
    var showCancelConfirm by remember { mutableStateOf(false) }
    var pendingStart by remember { mutableStateOf(false) }
    var waypointLabel by remember { mutableStateOf("") }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { result ->
        if (result.values.any { it }) {
            vm.startRecording(name, mode)
        } else {
            vm.showMessage(com.nortia.app.i18n.Strings.tr("Sin permiso de ubicación no se puede grabar el recorrido."))
        }
        pendingStart = false
    }

    LaunchedEffect(state.status) {
        if (state.status != TrackRecorderStatus.IDLE) {
            name = savedName
            mode = savedMode
        }
    }

    fun requestStart() {
        if (session == null) {
            vm.showMessage(com.nortia.app.i18n.Strings.tr("Inicia sesión para grabar recorridos."))
            vm.go(AppScreen.Login)
            return
        }
        if (LocationHelper.hasPermission(context)) {
            vm.startRecording(name, mode)
        } else {
            pendingStart = true
            permissionLauncher.launch(
                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION),
            )
        }
    }

    BackHandler { vm.go(AppScreen.Tracks) }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().navigationBarsPadding()) {
            TracksTopBar(tr("Grabar recorrido"), onBack = { vm.go(AppScreen.Tracks) })
            Column(
                modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (state.status == TrackRecorderStatus.IDLE) {
                    SettingsSectionCard(title = tr("Antes de empezar")) {
                        OutlinedTextField(
                            value = name,
                            onValueChange = { name = it.take(80) },
                            label = { Text(tr("Nombre del recorrido")) },
                            placeholder = { Text(tr("Ej. Malecón al atardecer")) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                        )
                        Spacer(Modifier.height(10.dp))
                        Text(tr("Modo"), style = MaterialTheme.typography.labelLarge)
                        Row(
                            Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(vertical = 4.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            listOf("walk" to tr("Caminar"), "bike" to tr("Bici"), "car" to tr("Auto"), "truck" to tr("Camión"), "ebike" to tr("Ebici"))
                                .forEach { (id, label) ->
                                    FilterChip(
                                        selected = mode == id,
                                        onClick = { mode = id; vm.setRecordingMode(id) },
                                        label = { Text(label) },
                                    )
                                }
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(tr("La grabación usa GPS con pantalla encendida o apagada mediante un servicio en primer plano. Mantén el teléfono con batería suficiente."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Button(
                        onClick = { requestStart() },
                        enabled = !pendingStart,
                        modifier = Modifier.fillMaxWidth().height(52.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        Icon(Icons.Default.PlayArrow, contentDescription = null)
                        Spacer(Modifier.width(6.dp))
                        Text(tr("Iniciar grabación"))
                    }
                } else {
                    SettingsSectionCard(title = savedName.ifBlank { tr("Recorrido") }) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            LinearProgressIndicator(
                                progress = { 0f },
                                modifier = Modifier.width(0.dp),
                            )
                            val recording = state.status == TrackRecorderStatus.RECORDING
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = if (recording) MaterialTheme.colorScheme.primary.copy(alpha = 0.16f)
                                else MaterialTheme.colorScheme.tertiary.copy(alpha = 0.16f),
                            ) {
                                Text(
                                    tr(if (recording) "● Grabando" else "Ⅱ En pausa"),
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                                    fontWeight = FontWeight.SemiBold,
                                    color = if (recording) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.tertiary,
                                )
                            }
                            Spacer(Modifier.width(10.dp))
                            Text(
                                trf("GPS {0}", tr(if (state.gpsMode == "high") "alta precisión" else "ahorro")),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Spacer(Modifier.height(12.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            StatBox(tr("Distancia"), formatDistance(state.distanceM), Modifier.weight(1f))
                            StatBox(tr("Tiempo"), formatElapsedHms(state.elapsedS), Modifier.weight(1f))
                        }
                        Spacer(Modifier.height(8.dp))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            StatBox(tr("Altura"),
                                state.elevation?.let { "${Math.round(it)} m" } ?: "—",
                                Modifier.weight(1f),
                            )
                            StatBox(tr("Ascenso"), "+${Math.round(state.ascentM)} m", Modifier.weight(1f))
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(
                            trf("Puntos GPS: {0} · Modo: {1}", state.points, trackModeLabel(savedMode)),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(12.dp))
                        Text(
                            tr("Puntos del recorrido"),
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = waypointLabel,
                            onValueChange = { waypointLabel = it.take(120) },
                            label = { Text(tr("Nombre del punto")) },
                            placeholder = { Text(tr("Nombre del punto (opcional)")) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                        )
                        Spacer(Modifier.height(8.dp))
                        OutlinedButton(
                            onClick = {
                                if (vm.markWaypoint(waypointLabel)) waypointLabel = ""
                            },
                            enabled = state.points > 0,
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(tr("Marcar punto"))
                        }
                        if (state.waypoints.isNotEmpty()) {
                            Spacer(Modifier.height(8.dp))
                            state.waypoints.forEachIndexed { index, waypoint ->
                                Row(
                                    modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Column(Modifier.weight(1f)) {
                                        Text(
                                            waypoint.label?.trim()?.takeIf { it.isNotEmpty() }
                                                ?: trf("Punto {0}", index + 1),
                                            fontWeight = FontWeight.SemiBold,
                                            style = MaterialTheme.typography.bodyMedium,
                                        )
                                        Text(
                                            String.format(Locale.US, "%.5f, %.5f", waypoint.lat, waypoint.lng),
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                    IconButton(onClick = { vm.removeWaypoint(index) }) {
                                        Icon(Icons.Default.Delete, contentDescription = tr("Quitar punto"))
                                    }
                                }
                            }
                        } else {
                            Spacer(Modifier.height(6.dp))
                            Text(
                                tr("Aún no has marcado puntos en este recorrido."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }

                    if (state.status == TrackRecorderStatus.RECORDING) {
                        OutlinedButton(
                            onClick = { vm.pauseRecording() },
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Pausar")) }
                    } else {
                        Button(
                            onClick = { vm.resumeRecording() },
                            modifier = Modifier.fillMaxWidth().height(50.dp),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Reanudar")) }
                    }
                    Button(
                        onClick = { vm.stopRecording() },
                        modifier = Modifier.fillMaxWidth().height(52.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Detener y guardar")) }
                    OutlinedButton(
                        onClick = { showCancelConfirm = true },
                        modifier = Modifier.fillMaxWidth().height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Descartar recorrido")) }
                    Text(tr("Puedes volver a Recorridos mientras grabas; la grabación continúa en segundo plano."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }

    if (showCancelConfirm) {
        AlertDialog(
            onDismissRequest = { showCancelConfirm = false },
            title = { Text(tr("¿Descartar este recorrido?")) },
            text = { Text(tr("Se perderán los puntos grabados y no se guardará nada.")) },
            confirmButton = {
                TextButton(onClick = {
                    showCancelConfirm = false
                    vm.cancelRecording()
                }) { Text(tr("Descartar")) }
            },
            dismissButton = { TextButton(onClick = { showCancelConfirm = false }) { Text(tr("Seguir grabando")) } },
        )
    }
}

@Composable
private fun StatBox(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(12.dp)) {
            Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
fun TrackDetailScreen(trackId: String, vm: NortiaViewModel) {
    val tracks by vm.tracks.collectAsState()
    val track = tracks.firstOrNull { it.id == trackId }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var gpxToSave by remember { mutableStateOf<String?>(null) }
    var showDeleteConfirm by remember { mutableStateOf(false) }

    val saver = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/gpx+xml")) { uri ->
        val content = gpxToSave
        gpxToSave = null
        if (uri != null && content != null) {
            scope.launch {
                val ok = withContext(Dispatchers.IO) {
                    try {
                        context.contentResolver.openOutputStream(uri)?.use { output ->
                            output.write(content.toByteArray(Charsets.UTF_8))
                        }
                        true
                    } catch (_: Exception) {
                        false
                    }
                }
                vm.showMessage(com.nortia.app.i18n.Strings.tr(if (ok) "Recorrido exportado en GPX." else "No pudimos guardar el archivo GPX."))
            }
        }
    }

    LaunchedEffect(trackId) {
        if (tracks.isEmpty() || tracks.none { it.id == trackId }) vm.loadTracks()
    }

    BackHandler { vm.go(AppScreen.Tracks) }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().navigationBarsPadding()) {
            TracksTopBar(
                title = track?.name ?: tr("Recorrido"),
                onBack = { vm.go(AppScreen.Tracks) },
                actions = {
                    if (track != null) {
                        IconButton(onClick = { showDeleteConfirm = true }) {
                            Icon(Icons.Default.Delete, contentDescription = tr("Eliminar"))
                        }
                    }
                },
            )
            if (track == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                return@Column
            }
            Column(
                modifier = Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                SettingsSectionCard {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StatBox(tr("Distancia"), formatDistance(track.distanceM), Modifier.weight(1f))
                        StatBox(tr("Duración"), formatDuration(track.durationS), Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        StatBox(tr("Ascenso"), "+${Math.round(track.ascentM)} m", Modifier.weight(1f))
                        StatBox(tr("Modo"), trackModeLabel(track.mode), Modifier.weight(1f))
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(
                        "Inicio: ${formatTrackDate(track.startedAt)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (track.pending) {
                        Text(tr(track.syncError ?: "Pendiente de sincronizar"),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.tertiary,
                        )
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (trackRouteStops(track) != null) {
                        Button(
                            onClick = { vm.openTrackAsRoute(track) },
                            modifier = Modifier.weight(1f).height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Usar como ruta"), maxLines = 1) }
                    }
                    if (trackPoints(track).size >= 2) {
                        OutlinedButton(
                            onClick = { vm.openTrackOnMap(track.id) },
                            modifier = Modifier.weight(1f).height(48.dp),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Ver en el mapa"), maxLines = 1) }
                    }
                }

                SettingsSectionCard(title = tr("Puntos del recorrido")) {
                    if (track.waypoints.isEmpty()) {
                        Text(
                            tr("Este recorrido no tiene puntos marcados."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        track.waypoints.forEachIndexed { index, waypoint ->
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        waypoint.label?.trim()?.takeIf { it.isNotEmpty() }
                                            ?: trf("Punto {0}", index + 1),
                                        fontWeight = FontWeight.SemiBold,
                                        style = MaterialTheme.typography.bodyMedium,
                                    )
                                    Text(
                                        String.format(Locale.US, "%.5f, %.5f", waypoint.lat, waypoint.lng),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                TextButton(onClick = { vm.openRouteTo(waypoint.lat, waypoint.lng, waypoint.label) }) {
                                    Text(tr("Ir a este punto"))
                                }
                            }
                        }
                    }
                }

                SettingsSectionCard(title = tr("Trazado")) {
                    val points = remember(track.id, track.points.size) { track.points }
                    if (points.size >= 2) {
                        TrackShapeCanvas(points, Modifier.fillMaxWidth().height(220.dp))
                    } else {
                        Text(tr("Este recorrido no incluye el trazado detallado en este dispositivo."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                SettingsSectionCard(title = tr("Perfil de elevación")) {
                    val elev = track.elevationProfile.filter { it.ele != null }
                    if (elev.size >= 2) {
                        val minEle = elev.minOf { it.ele!! }
                        val maxEle = elev.maxOf { it.ele!! }
                        Text(
                            trf("Mín. {0} m · Máx. {1} m · Ascenso +{2} m", Math.round(minEle), Math.round(maxEle), Math.round(track.ascentM)),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(8.dp))
                        ElevationChart(elev, Modifier.fillMaxWidth().height(170.dp))
                    } else {
                        Text(tr("Sin datos de elevación para este recorrido."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                Button(
                    onClick = {
                        val content = vm.exportTrackGpx(track) ?: return@Button
                        gpxToSave = content
                        saver.launch(gpxFileName(track.name))
                    },
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                    shape = RoundedCornerShape(12.dp),
                ) { Text(tr("Exportar GPX")) }

                if (track.pending) {
                    OutlinedButton(
                        onClick = { vm.syncPendingNow() },
                        modifier = Modifier.fillMaxWidth().height(50.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Sincronizar ahora")) }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }

    if (showDeleteConfirm && track != null) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text(tr("¿Eliminar recorrido?")) },
            text = { Text(trf("Se eliminará “{0}” de tu cuenta y de este dispositivo.", track.name)) },
            confirmButton = {
                TextButton(onClick = {
                    showDeleteConfirm = false
                    vm.deleteTrack(track)
                }) { Text(tr("Eliminar")) }
            },
            dismissButton = { TextButton(onClick = { showDeleteConfirm = false }) { Text(tr("Cancelar")) } },
        )
    }
}

@Composable
private fun TrackShapeCanvas(points: List<com.nortia.app.data.GeoPoint>, modifier: Modifier) {
    val stroke = MaterialTheme.colorScheme.primary
    val background = MaterialTheme.colorScheme.surfaceContainerHigh
    val sampled = remember(points) {
        if (points.size <= 1200) points else {
            val step = points.size / 1200
            points.filterIndexed { index, _ -> index % step == 0 || index == points.lastIndex }
        }
    }
    Canvas(modifier) {
        drawRect(background)
        if (sampled.size < 2) return@Canvas
        val minLat = sampled.minOf { it.lat }
        val maxLat = sampled.maxOf { it.lat }
        val minLng = sampled.minOf { it.lng }
        val maxLng = sampled.maxOf { it.lng }
        val spanLat = (maxLat - minLat).takeIf { it > 1e-9 } ?: 1e-9
        val spanLng = (maxLng - minLng).takeIf { it > 1e-9 } ?: 1e-9
        val pad = 24f
        val width = size.width - pad * 2
        val height = size.height - pad * 2
        val scale = minOf(width / spanLng.toFloat(), height / spanLat.toFloat())
        val drawnWidth = spanLng.toFloat() * scale
        val drawnHeight = spanLat.toFloat() * scale
        val offsetX = (size.width - drawnWidth) / 2f
        val offsetY = (size.height - drawnHeight) / 2f
        val path = Path()
        sampled.forEachIndexed { index, p ->
            val x = offsetX + ((p.lng - minLng) / spanLng * drawnWidth).toFloat()
            val y = offsetY + ((maxLat - p.lat) / spanLat * drawnHeight).toFloat()
            if (index == 0) path.moveTo(x, y) else path.lineTo(x, y)
        }
        drawPath(path, color = stroke, style = Stroke(width = 5f, cap = StrokeCap.Round))
        val start = sampled.first()
        val end = sampled.last()
        val sx = offsetX + ((start.lng - minLng) / spanLng * drawnWidth).toFloat()
        val sy = offsetY + ((maxLat - start.lat) / spanLat * drawnHeight).toFloat()
        val ex = offsetX + ((end.lng - minLng) / spanLng * drawnWidth).toFloat()
        val ey = offsetY + ((maxLat - end.lat) / spanLat * drawnHeight).toFloat()
        drawCircle(Color(0xFF2F9E6F), radius = 8f, center = Offset(sx, sy))
        drawCircle(Color(0xFFC44545), radius = 8f, center = Offset(ex, ey))
    }
}

@Composable
private fun ElevationChart(points: List<com.nortia.app.data.TrackElevationPoint>, modifier: Modifier) {
    val lineColor = MaterialTheme.colorScheme.primary
    val fillColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.18f)
    val baselineColor = MaterialTheme.colorScheme.outlineVariant
    val sampled = remember(points) {
        if (points.size <= 1200) points else {
            val step = points.size / 1200
            points.filterIndexed { index, _ -> index % step == 0 || index == points.lastIndex }
        }
    }
    Canvas(modifier) {
        if (sampled.size < 2) return@Canvas
        val minD = sampled.first().d
        val maxD = sampled.last().d.takeIf { it > minD + 0.01 } ?: (minD + 1.0)
        val minE = sampled.minOf { it.ele ?: 0.0 }
        val maxE = sampled.maxOf { it.ele ?: 0.0 }
        val spanE = (maxE - minE).takeIf { it > 0.5 } ?: 1.0
        val padTop = 12f
        val padBottom = 12f
        val chartH = size.height - padTop - padBottom
        fun xOf(d: Double): Float = ((d - minD) / (maxD - minD)).coerceIn(0.0, 1.0).toFloat() * size.width
        fun yOf(e: Double): Float = padTop + (1.0 - ((e - minE) / spanE).coerceIn(0.0, 1.0)).toFloat() * chartH
        drawLine(baselineColor, Offset(0f, size.height - padBottom), Offset(size.width, size.height - padBottom), strokeWidth = 2f)
        val line = Path()
        val fill = Path()
        sampled.forEachIndexed { index, p ->
            val x = xOf(p.d)
            val y = yOf(p.ele ?: minE)
            if (index == 0) {
                line.moveTo(x, y)
                fill.moveTo(x, size.height - padBottom)
                fill.lineTo(x, y)
            } else {
                line.lineTo(x, y)
                fill.lineTo(x, y)
            }
        }
        fill.lineTo(xOf(sampled.last().d), size.height - padBottom)
        fill.close()
        drawPath(fill, color = fillColor)
        drawPath(line, color = lineColor, style = Stroke(width = 4f, cap = StrokeCap.Round))
    }
}

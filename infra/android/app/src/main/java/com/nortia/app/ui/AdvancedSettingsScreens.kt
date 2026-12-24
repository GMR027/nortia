package com.nortia.app.ui

import android.content.Context
import android.net.Uri
import android.speech.tts.TextToSpeech
import android.os.Bundle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.acceptLegalDocuments
import com.nortia.app.checkVersionsAndAnnouncements
import com.nortia.app.clearAccountFeedback
import com.nortia.app.clearAmbientMapCache
import com.nortia.app.clearPendingQueue
import com.nortia.app.closeLegal
import com.nortia.app.deleteAccount
import com.nortia.app.exportAccountData
import com.nortia.app.go
import com.nortia.app.loadLegal
import com.nortia.app.loadStorageInfo
import com.nortia.app.markLatestVersionSeen
import com.nortia.app.markVersionSeen
import com.nortia.app.openLegal
import com.nortia.app.openUpdateDialog
import com.nortia.app.removeCustomMarker
import com.nortia.app.saveCustomMarker
import com.nortia.app.saveVehicleProfile
import com.nortia.app.setA11yHighContrast
import com.nortia.app.setA11yReduceMotion
import com.nortia.app.setA11yTextLarge
import com.nortia.app.setJunctionDistance
import com.nortia.app.setJunctionDuration
import com.nortia.app.setJunctionMode
import com.nortia.app.setJunctionTrigger
import com.nortia.app.setMap3DImmersive
import com.nortia.app.setMapMarkerSize
import com.nortia.app.setMarkerAnchor
import com.nortia.app.setMarkerPreset
import com.nortia.app.setMarkerRotation
import com.nortia.app.setMarkerScale
import com.nortia.app.setTtsEngine
import com.nortia.app.setVoiceLocale
import com.nortia.app.setVoiceRate
import com.nortia.app.setVoiceVolume
import com.nortia.app.showMessage
import com.nortia.app.syncPendingNow
import com.nortia.app.toggle3D
import com.nortia.app.data.JunctionSettings
import com.nortia.app.data.AppConfig
import com.nortia.app.data.MarkerAssets
import com.nortia.app.data.MarkerSizing
import com.nortia.app.data.OfflineMapsManager
import com.nortia.app.i18n.AppLocale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

private fun parseDecimalOrNull(text: String): Double? {
    val trimmed = text.trim().replace(',', '.')
    if (trimmed.isEmpty()) return null
    return trimmed.toDoubleOrNull()
}

private fun numberText(value: Double?): String {
    if (value == null) return ""
    return if (value == value.toLong().toDouble()) value.toLong().toString() else value.toString()
}

private fun formatBytesShort(bytes: Long): String = OfflineMapsManager.formatBytes(bytes)

private fun markerModel(preset: String, localFile: String?): Any {
    if (preset == "custom_png" && !localFile.isNullOrBlank() && File(localFile).exists()) {
        return File(localFile)
    }
    val asset = MarkerAssets.assetPath(preset) ?: "markers/arrow-red.png"
    return "file:///android_asset/$asset"
}

@Composable
fun SettingsManeuverScreen(vm: NortiaViewModel) {
    val junction by vm.junctionSettings.collectAsState()
    var distance by remember { mutableStateOf(junction.distanceM.toFloat()) }

    LaunchedEffect(junction.distanceM) { distance = junction.distanceM.toFloat() }
    BackHandler { vm.go(AppScreen.Settings) }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Vista de maniobra"), onBack = { vm.go(AppScreen.Settings) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingsSectionCard(title = tr("Vista 2D de maniobra")) {
                    Text(
                        tr("Elige cómo mostrar la vista 2D de la próxima maniobra durante la navegación."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    listOf(
                        Triple("split", tr("Dividida"), tr("La vista 2D aparece en una tarjeta compacta sobre el mapa.")),
                        Triple("fullscreen", tr("Pantalla completa"), tr("La vista 2D ocupa una tarjeta más grande sobre el mapa.")),
                        Triple("off", tr("Desactivada"), tr("Solo se muestra el mapa y la indicación de la maniobra.")),
                    ).forEach { (value, title, body) ->
                        Surface(
                            modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp).clickable {
                                vm.setJunctionMode(value)
                            },
                            shape = RoundedCornerShape(12.dp),
                            color = if (junction.mode == value) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)
                            else MaterialTheme.colorScheme.surfaceContainerHigh,
                            border = BorderStroke(
                                1.dp,
                                if (junction.mode == value) MaterialTheme.colorScheme.primary
                                else MaterialTheme.colorScheme.outlineVariant,
                            ),
                        ) {
                            Column(Modifier.padding(12.dp)) {
                                Text(tr(title), fontWeight = FontWeight.SemiBold)
                                Text(tr(body), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(tr("¿Cuándo mostrarla?"), style = MaterialTheme.typography.labelLarge)
                    Row(
                        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(vertical = 4.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        listOf(
                            "all_maneuvers" to tr("Todas"),
                            "complex_only" to tr("Solo complejas"),
                            "manual" to tr("Manual"),
                        ).forEach { (value, label) ->
                            FilterChip(
                                selected = junction.trigger == value,
                                onClick = { vm.setJunctionTrigger(value) },
                                label = { Text(tr(label)) },
                            )
                        }
                    }
                    Text(
                        trf("Distancia para mostrarla: {0} m", junction.distanceM),
                        style = MaterialTheme.typography.labelLarge,
                        modifier = Modifier.padding(top = 8.dp),
                    )
                    Slider(
                        value = distance,
                        onValueChange = { distance = it },
                        onValueChangeFinished = { vm.setJunctionDistance(distance.roundToInt()) },
                        valueRange = JunctionSettings.MIN_DISTANCE_M.toFloat()..JunctionSettings.MAX_DISTANCE_M.toFloat(),
                        steps = 14,
                    )
                    Text(tr("Duración en pantalla"), style = MaterialTheme.typography.labelLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf(
                            "until_passed" to tr("Hasta pasarla"),
                            "3s" to tr("3 s"),
                            "5s" to tr("5 s"),
                        ).forEach { (value, label) ->
                            FilterChip(
                                selected = junction.duration == value,
                                onClick = { vm.setJunctionDuration(value) },
                                label = { Text(tr(label)) },
                            )
                        }
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
fun SettingsMap3DScreen(vm: NortiaViewModel) {
    val immersive by vm.map3DImmersive.collectAsState()
    val is3D by vm.is3D.collectAsState()

    BackHandler { vm.go(AppScreen.Settings) }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Mapa 3D e inmersivo"), onBack = { vm.go(AppScreen.Settings) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingsSectionCard(title = tr("Mapa 3D e inmersivo")) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Mapa en 3D"), fontWeight = FontWeight.Medium)
                            Text(tr("Inclina el mapa para ver relieve y edificios."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(checked = is3D, onCheckedChange = { vm.toggle3D() })
                    }
                    HorizontalDivider(Modifier.padding(vertical = 8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Modo inmersivo"), fontWeight = FontWeight.Medium)
                            Text(tr("Más inclinación y zoom al seguir la ruta en navegación."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(checked = immersive, onCheckedChange = { vm.setMap3DImmersive(it) })
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

private fun readBytesLimited(context: Context, uri: Uri, maxBytes: Int): ByteArray? {
    return try {
        context.contentResolver.openInputStream(uri)?.use { input ->
            val out = java.io.ByteArrayOutputStream()
            val buffer = ByteArray(8192)
            var total = 0
            while (true) {
                val read = input.read(buffer)
                if (read <= 0) break
                total += read
                if (total > maxBytes) return null
                out.write(buffer, 0, read)
            }
            out.toByteArray()
        }
    } catch (_: Exception) {
        null
    }
}

@Composable
fun SettingsMarkerScreen(vm: NortiaViewModel) {
    val marker by vm.markerSettings.collectAsState()
    val localFile by vm.markerLocalFile.collectAsState()
    val busy by vm.markerBusy.collectAsState()
    val mapSize by vm.mapMarkerSize.collectAsState()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    BackHandler { vm.go(AppScreen.Settings) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            scope.launch {
                val bytes = withContext(Dispatchers.IO) { readBytesLimited(context, uri, 2 * 1024 * 1024) }
                if (bytes == null) vm.showMessage(com.nortia.app.i18n.Strings.tr("La imagen debe ser PNG/WebP de máximo 2 MB."))
                else vm.saveCustomMarker(bytes)
            }
        }
    }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Marcador del vehículo"), onBack = { vm.go(AppScreen.Settings) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingsSectionCard(title = tr("Vista previa")) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(
                            modifier = Modifier.size(110.dp),
                            shape = RoundedCornerShape(16.dp),
                            color = MaterialTheme.colorScheme.surfaceContainerHigh,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                AsyncImage(
                                    model = markerModel(marker.preset, localFile),
                                    contentDescription = tr("Marcador actual"),
                                    contentScale = ContentScale.Fit,
                                    modifier = Modifier.size((72 * marker.scale).dp.coerceAtMost(104.dp)),
                                )
                            }
                        }
                        Spacer(Modifier.width(14.dp))
                        Column(Modifier.weight(1f)) {
                            Text(MarkerAssets.localizedLabel(marker.preset, LocalAppLanguage.current), fontWeight = FontWeight.SemiBold)
                            Text(
                                tr(if (marker.preset == "custom_png") "Imagen PNG propia" else "Preset integrado"),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(8.dp))
                            Button(
                                onClick = {
                                    picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                                },
                                enabled = !busy,
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr(if (marker.customPath == null && localFile == null) "Subir PNG" else "Cambiar PNG")) }
                            if (marker.customPath != null || localFile != null) {
                                TextButton(onClick = { vm.removeCustomMarker() }, enabled = !busy) {
                                    Text(tr("Quitar imagen personalizada"))
                                }
                            }
                        }
                    }
                    if (busy) {
                        Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                            Spacer(Modifier.width(8.dp))
                            Text(tr("Procesando imagen…"), style = MaterialTheme.typography.bodySmall)
                        }
                    }
                    Text(tr("PNG o WebP con transparencia, mínimo 64 × 64 px y máximo 2 MB. Se ajusta automáticamente a 256 px."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 8.dp),
                    )
                }

                SettingsSectionCard(title = tr("Presets")) {
                    val presets = MarkerAssets.presets.filter { it.first != "custom_png" }
                    presets.chunked(2).forEach { row ->
                        Row(Modifier.fillMaxWidth().padding(vertical = 3.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            row.forEach { (id, _) ->
                                val selected = marker.preset == id
                                val label = MarkerAssets.localizedLabel(id, LocalAppLanguage.current)
                                Surface(
                                    modifier = Modifier.weight(1f).clickable { vm.setMarkerPreset(id) },
                                    shape = RoundedCornerShape(12.dp),
                                    color = if (selected) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)
                                    else MaterialTheme.colorScheme.surfaceContainerHigh,
                                    border = BorderStroke(
                                        1.dp,
                                        if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                    ),
                                ) {
                                    Row(Modifier.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                        AsyncImage(
                                            model = markerModel(id, null),
                                            contentDescription = label,
                                            contentScale = ContentScale.Fit,
                                            modifier = Modifier.size(44.dp),
                                        )
                                        Spacer(Modifier.width(8.dp))
                                        Text(label, style = MaterialTheme.typography.bodySmall, fontWeight = if (selected) FontWeight.Bold else FontWeight.Normal)
                                    }
                                }
                            }
                            if (row.size == 1) Spacer(Modifier.weight(1f))
                        }
                    }
                }

                SettingsSectionCard(title = tr("Tamaño y orientación")) {
                    Text(trf("Escala del marcador: {0}×", String.format(Locale.US, "%.1f", marker.scale)))
                    Slider(
                        value = marker.scale,
                        onValueChange = { vm.setMarkerScale(it) },
                        valueRange = MarkerSizing.MARKER_SCALE_MIN..MarkerSizing.MARKER_SCALE_MAX,
                        steps = 14,
                    )
                    Text(tr("Anclaje"), style = MaterialTheme.typography.labelLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(vertical = 4.dp)) {
                        listOf("center" to tr("Centro"), "top" to tr("Arriba"), "bottom" to tr("Abajo")).forEach { (value, label) ->
                            FilterChip(
                                selected = marker.anchor == value,
                                onClick = { vm.setMarkerAnchor(value) },
                                label = { Text(tr(label)) },
                            )
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Girar con el mapa"), fontWeight = FontWeight.Medium)
                            Text(tr("El marcador rota con el rumbo del mapa."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(checked = marker.rotation, onCheckedChange = { vm.setMarkerRotation(it) })
                    }
                    HorizontalDivider(Modifier.padding(vertical = 8.dp))
                    Text(trf("Tamaño de marcadores de lugares: {0}×", String.format(Locale.US, "%.1f", mapSize)))
                    Slider(
                        value = mapSize,
                        onValueChange = { vm.setMapMarkerSize(it) },
                        valueRange = MarkerSizing.MAP_MARKER_SIZE_MIN..MarkerSizing.MAP_MARKER_SIZE_MAX,
                        steps = 14,
                    )
                    Text(
                        tr("Aplica a lugares guardados y sitios cercanos en el mapa."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
fun SettingsVehicleScreen(vm: NortiaViewModel) {
    val profile by vm.vehicleProfile.collectAsState()
    var height by remember { mutableStateOf(numberText(profile.truckHeightM)) }
    var weight by remember { mutableStateOf(numberText(profile.truckWeightT)) }
    var width by remember { mutableStateOf(numberText(profile.truckWidthM)) }
    var length by remember { mutableStateOf(numberText(profile.truckLengthM)) }
    var range by remember { mutableStateOf(numberText(profile.ebikeRangeKm)) }
    var error by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(profile) {
        height = numberText(profile.truckHeightM)
        weight = numberText(profile.truckWeightT)
        width = numberText(profile.truckWidthM)
        length = numberText(profile.truckLengthM)
        range = numberText(profile.ebikeRangeKm)
    }
    BackHandler { vm.go(AppScreen.Settings) }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Vehículo y camión"), onBack = { vm.go(AppScreen.Settings) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingsSectionCard(title = tr("Perfil de camión")) {
                    Text(tr("Estas medidas se envían a Valhalla al calcular rutas en modo Camión para evitar puentes y calles restringidas."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = height,
                            onValueChange = { height = it },
                            label = { Text(tr("Altura (m)")) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        )
                        OutlinedTextField(
                            value = weight,
                            onValueChange = { weight = it },
                            label = { Text(tr("Peso (t)")) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = width,
                            onValueChange = { width = it },
                            label = { Text(tr("Ancho (m)")) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        )
                        OutlinedTextField(
                            value = length,
                            onValueChange = { length = it },
                            label = { Text(tr("Largo (m)")) },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            singleLine = true,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        )
                    }
                    Text(tr("Límites: altura ≤ 6 m, peso ≤ 100 t, ancho ≤ 5 m, largo ≤ 30 m. Deja vacío lo que no quieras aplicar."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }

                SettingsSectionCard(title = tr("Bici eléctrica (ebici)")) {
                    OutlinedTextField(
                        value = range,
                        onValueChange = { range = it },
                        label = { Text(tr("Autonomía (km)")) },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                    )
                    Text(tr("Se usa para avisar si una ruta supera la autonomía configurada (máximo 500 km)."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }

                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                Button(
                    onClick = {
                        error = null
                        val values = listOf(height, weight, width, length, range).map { parseDecimalOrNull(it) }
                        if (values.any { it != null && (!it.isFinite() || it <= 0) }) {
                            error = com.nortia.app.i18n.Strings.tr("Escribe números positivos o deja el campo vacío.")
                            return@Button
                        }
                        if ((values[0] ?: 0.0) > 6.0 || (values[1] ?: 0.0) > 100.0 ||
                            (values[2] ?: 0.0) > 5.0 || (values[3] ?: 0.0) > 30.0 ||
                            (values[4] ?: 0.0) > 500.0
                        ) {
                            error = com.nortia.app.i18n.Strings.tr("Alguna medida supera el máximo permitido.")
                            return@Button
                        }
                        vm.saveVehicleProfile(values[0], values[1], values[2], values[3], values[4])
                    },
                    modifier = Modifier.fillMaxWidth().height(50.dp),
                    shape = RoundedCornerShape(12.dp),
                ) { Text(tr("Guardar perfil")) }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
fun SettingsVoiceScreen(vm: NortiaViewModel) {
    val voice by vm.voiceSettings.collectAsState()
    val selectedEngine by vm.ttsEngine.collectAsState()
    val context = LocalContext.current
    var rate by remember { mutableStateOf(voice.rate) }
    var volume by remember { mutableStateOf(voice.volume) }
    var engines by remember { mutableStateOf<List<Pair<String, String>>>(emptyList()) }
    var tts by remember { mutableStateOf<TextToSpeech?>(null) }
    var ttsError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(voice.rate) { rate = voice.rate }
    LaunchedEffect(voice.volume) { volume = voice.volume }

    DisposableEffect(selectedEngine) {
        tts = null
        ttsError = null
        lateinit var instance: TextToSpeech
        val listener = TextToSpeech.OnInitListener { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts = instance
                engines = instance.engines.orEmpty().map { it.name to it.label }
            } else {
                ttsError = com.nortia.app.i18n.Strings.tr("No hay un motor de voz disponible en el dispositivo.")
            }
        }
        instance = try {
            if (selectedEngine.isNullOrBlank()) TextToSpeech(context, listener)
            else TextToSpeech(context, listener, selectedEngine)
        } catch (_: Exception) {
            TextToSpeech(context, listener)
        }
        onDispose {
            try {
                instance.stop()
                instance.shutdown()
            } catch (_: Exception) {
            }
            tts = null
        }
    }

    fun localeFor(id: String): Locale = when (id) {
        "en_US" -> Locale.US
        "es_ES" -> Locale("es", "ES")
        else -> Locale("es", "MX")
    }

    BackHandler { vm.go(AppScreen.Settings) }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Voz y navegación"), onBack = { vm.go(AppScreen.Settings) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingsSectionCard(title = tr("Voz")) {
                    Text(tr("Se usa el motor nativo de texto a voz de Android. Las voces sin conexión instaladas en el sistema funcionan con la pantalla apagada."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(10.dp))
                    Text(tr("Idioma"), style = MaterialTheme.typography.labelLarge)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.padding(vertical = 4.dp)) {
                        listOf("es_MX" to tr("Español MX"), "es_ES" to tr("Español ES"), "en_US" to tr("English US")).forEach { (id, label) ->
                            FilterChip(
                                selected = voice.locale == id,
                                onClick = { vm.setVoiceLocale(id) },
                                label = { Text(tr(label)) },
                            )
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(trf("Velocidad: {0}×", String.format(Locale.US, "%.2f", voice.rate)))
                    Slider(
                        value = rate,
                        onValueChange = { rate = it },
                        onValueChangeFinished = { vm.setVoiceRate(rate) },
                        valueRange = 0.7f..1.3f,
                        steps = 11,
                    )
                    Text(trf("Volumen: {0} %", (voice.volume * 100).roundToInt()))
                    Slider(
                        value = volume,
                        onValueChange = { volume = it },
                        onValueChangeFinished = { vm.setVoiceVolume(volume) },
                        valueRange = 0f..1f,
                        steps = 9,
                    )
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = {
                            val current = tts
                            if (current == null) {
                                vm.showMessage(com.nortia.app.i18n.Strings.tr("El motor de voz aún no está listo."))
                            } else {
                                try {
                                    current.language = localeFor(voice.locale)
                                    current.setSpeechRate(voice.rate)
                                    current.setPitch(1f)
                                    val params = Bundle().apply {
                                        putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, voice.volume)
                                    }
                                    val sample = if (voice.locale == "en_US") {
                                        "Nortia navigation test. Turn right in two hundred meters."
                                    } else {
                                        "Prueba de voz de Nortia. Gira a la derecha en doscientos metros."
                                    }
                                    current.speak(sample, TextToSpeech.QUEUE_FLUSH, params, "nortia-test")
                                } catch (_: Exception) {
                                    vm.showMessage(com.nortia.app.i18n.Strings.tr("No pudimos reproducir la voz de prueba."))
                                }
                            }
                        },
                        enabled = tts != null,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Probar voz")) }
                    ttsError?.let {
                        Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 6.dp))
                    }
                }

                SettingsSectionCard(title = tr("Motor TTS del sistema")) {
                    Text(tr("Puedes elegir entre los motores instalados en el teléfono."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(6.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                        FilterChip(
                            selected = selectedEngine == null,
                            onClick = { vm.setTtsEngine(null) },
                            label = { Text(tr("Automático")) },
                        )
                        engines.forEach { (name, label) ->
                            FilterChip(
                                selected = selectedEngine == name,
                                onClick = { vm.setTtsEngine(name) },
                                label = { Text(tr(label)) },
                            )
                        }
                    }
                    Text(tr("Los modelos Piper nativos requieren un motor y modelos externos de gran tamaño; esta versión usa las voces nativas de Android con la misma preferencia de idioma, velocidad y volumen."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 8.dp),
                    )
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
fun SettingsAccessibilityScreen(vm: NortiaViewModel) {
    val largeText by vm.a11yTextLarge.collectAsState()
    val highContrast by vm.a11yHighContrast.collectAsState()
    val reduceMotion by vm.a11yReduceMotion.collectAsState()
    BackHandler { vm.go(AppScreen.Settings) }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Accesibilidad"), onBack = { vm.go(AppScreen.Settings) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingsSectionCard(title = tr("Lectura y movimiento")) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Texto más grande"), fontWeight = FontWeight.Medium)
                            Text(tr("Aumenta el tamaño de letra en toda la app."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(checked = largeText, onCheckedChange = { vm.setA11yTextLarge(it) })
                    }
                    HorizontalDivider(Modifier.padding(vertical = 8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Alto contraste"), fontWeight = FontWeight.Medium)
                            Text(tr("Colores más luminosos y bordes más marcados."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(checked = highContrast, onCheckedChange = { vm.setA11yHighContrast(it) })
                    }
                    HorizontalDivider(Modifier.padding(vertical = 8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(tr("Reducir animaciones"), fontWeight = FontWeight.Medium)
                            Text(tr("Los movimientos de cámara del mapa se vuelven instantáneos."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Switch(checked = reduceMotion, onCheckedChange = { vm.setA11yReduceMotion(it) })
                    }
                }
                SettingsSectionCard(title = tr("Vista previa")) {
                    Text(tr("Así se verá el texto en Nortia."), style = MaterialTheme.typography.bodyLarge)
                    Spacer(Modifier.height(6.dp))
                    Text(tr("Las preferencias se guardan en el dispositivo y se sincronizan con tu cuenta cuando inicias sesión."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
fun SettingsStorageScreen(vm: NortiaViewModel) {
    val usage by vm.storageUsage.collectAsState()
    val quotas by vm.storageQuotas.collectAsState()
    val loading by vm.storageLoading.collectAsState()
    val error by vm.storageError.collectAsState()
    val pending by vm.pendingSyncCount.collectAsState()
    val lastError by vm.lastSyncError.collectAsState()
    val localStates by vm.offlineLocal.collectAsState()
    var showClearQueue by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { vm.loadStorageInfo(); vm.refreshSyncState() }
    BackHandler { vm.go(AppScreen.Settings) }

    val localOfflineBytes = localStates.values
        .filter { it.status == "ready" || it.status == "downloading" || it.status == "paused" }
        .sumOf { it.downloadedBytes.coerceAtLeast(0) }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Almacenamiento y sincronización"), onBack = { vm.go(AppScreen.Settings) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingsSectionCard(title = tr("Uso en la nube")) {
                    error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                    if (loading && usage == null) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                            Spacer(Modifier.width(8.dp))
                            Text(tr("Calculando uso…"))
                        }
                    } else {
                        val u = usage
                        val q = quotas
                        val total = (u?.photosBytes ?: 0L) + (u?.offlineBytes ?: 0L)
                        val quota = q?.freeBytes ?: (500L * 1024 * 1024)
                        Text(
                            trf("{0} usados de {1}", formatBytesShort(total), formatBytesShort(quota)),
                            fontWeight = FontWeight.SemiBold,
                        )
                        Spacer(Modifier.height(6.dp))
                        LinearProgressIndicator(
                            progress = { (total.toFloat() / quota.toFloat()).coerceIn(0f, 1f) },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(Modifier.height(10.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                            Surface(
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            ) {
                                Column(Modifier.padding(12.dp)) {
                                    Text(tr("Fotos"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text(formatBytesShort(u?.photosBytes ?: 0L), fontWeight = FontWeight.SemiBold)
                                    Text(trf("{0} fotos", u?.photosCount ?: 0), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                            Surface(
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.surfaceContainerHigh,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            ) {
                                Column(Modifier.padding(12.dp)) {
                                    Text(tr("Mapas offline"), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text(formatBytesShort(u?.offlineBytes ?: 0L), fontWeight = FontWeight.SemiBold)
                                    Text(
                                        trf("{0} regiones · {1} en este equipo", u?.offlineCount ?: 0, formatBytesShort(localOfflineBytes)),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                            }
                        }
                        q?.let {
                            Text(
                                trf("Plan gratuito: {0} · Premium: {1}", formatBytesShort(it.freeBytes), formatBytesShort(it.premiumBytes)),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(top = 8.dp),
                            )
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { vm.loadStorageInfo() }, shape = RoundedCornerShape(12.dp)) {
                            Text(tr("Actualizar"))
                        }
                        OutlinedButton(onClick = { vm.go(AppScreen.OfflineMaps) }, shape = RoundedCornerShape(12.dp)) {
                            Text(tr("Gestionar mapas"))
                        }
                    }
                }

                SettingsSectionCard(title = tr("Cola sin conexión")) {
                    Text(
                        trf("{0} operación(es) pendientes de sincronizar.", pending),
                        fontWeight = FontWeight.SemiBold,
                    )
                    if (!lastError.isNullOrBlank()) {
                        Text(
                            trf("Último error: {0}", lastError ?: ""),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { vm.syncPendingNow() },
                            enabled = pending > 0,
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Sincronizar ahora")) }
                        OutlinedButton(
                            onClick = { showClearQueue = true },
                            enabled = pending > 0,
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Vaciar cola")) }
                    }
                    Text(tr("Los lugares, fotos, recorridos y ajustes que guardes sin conexión se acumulan aquí y se envían automáticamente al volver la señal."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 8.dp),
                    )
                }

                SettingsSectionCard(title = tr("Caché del mapa")) {
                    Text(tr("La caché temporal acelera la carga del mapa en este dispositivo; puedes borrarla sin afectar tus regiones descargadas."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { vm.clearAmbientMapCache() }, shape = RoundedCornerShape(12.dp)) {
                            Text(tr("Limpiar caché temporal"))
                        }
                        OutlinedButton(onClick = { vm.go(AppScreen.OfflineMaps) }, shape = RoundedCornerShape(12.dp)) {
                            Text(tr("Mapas sin conexión"))
                        }
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }

    if (showClearQueue) {
        AlertDialog(
            onDismissRequest = { showClearQueue = false },
            title = { Text(tr("¿Vaciar la cola pendiente?")) },
            text = { Text(tr("Se descartarán los cambios que aún no se han enviado al servidor.")) },
            confirmButton = {
                TextButton(onClick = {
                    showClearQueue = false
                    vm.clearPendingQueue()
                }) { Text(tr("Vaciar")) }
            },
            dismissButton = { TextButton(onClick = { showClearQueue = false }) { Text(tr("Cancelar")) } },
        )
    }
}

@Composable
fun SettingsAboutScreen(vm: NortiaViewModel) {
    val versions by vm.appVersions.collectAsState()
    val notice by vm.latestVersionNotice.collectAsState()
    val settings by vm.versionSettings.collectAsState()
    val session by vm.session.collectAsState()
    val context = LocalContext.current
    val latest = versions.firstOrNull()
    val language = LocalAppLanguage.current

    BackHandler { vm.go(AppScreen.Settings) }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Acerca de Nortia"), onBack = { vm.go(AppScreen.Settings) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingsSectionCard(title = tr("Versión")) {
                    Text(trf("Nortia {0}", AppConfig.APP_VERSION_NAME), fontWeight = FontWeight.SemiBold)
                    Text(tr("Canal estable · Android nativo (Material 3)"),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { vm.go(AppScreen.WhatsNew) }, shape = RoundedCornerShape(12.dp)) {
                            Text(tr("Novedades"))
                        }
                        OutlinedButton(onClick = { vm.openLegal(AppScreen.SettingsAbout) }, shape = RoundedCornerShape(12.dp)) {
                            Text(tr("Documentos legales"))
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = { vm.openUpdateDialog() },
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Buscar actualizaciones")) }
                    latest?.let {
                        Text(
                            trf("Última versión publicada: {0}", it.version) +
                                (settings?.currentVersion?.let { cur -> trf(" (servidor: {0})", cur) } ?: ""),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 8.dp),
                        )
                    }
                    if (notice != null) {
                        Spacer(Modifier.height(8.dp))
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.primary.copy(alpha = 0.14f),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.5f)),
                        ) {
                            Column(Modifier.padding(12.dp)) {
                                Text(trf("Nueva versión disponible: {0}", notice!!.version), fontWeight = FontWeight.SemiBold)
                                notice!!.localizedNotes(language).takeIf { it.isNotBlank() }?.let { Text(it, style = MaterialTheme.typography.bodySmall) }
                                Row {
                                    TextButton(onClick = { vm.openUpdateDialog() }) { Text(tr("Actualizar")) }
                                    TextButton(onClick = { vm.go(AppScreen.WhatsNew) }) { Text(tr("Ver novedades")) }
                                }
                            }
                        }
                    }
                }

                SettingsSectionCard(title = tr("Soporte y atribución")) {
                    Text(tr("¿Tienes un problema o sugerencia? Escríbenos y revisaremos tu caso."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = { vm.go(AppScreen.Support()) },
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Escribir a soporte")) }
                    Spacer(Modifier.height(8.dp))
                    Text(tr("Mapas, POIs y búsqueda con datos abiertos de OpenStreetMap y OpenFreeMap. Relieve con Mapzen/AWS Terrain Tiles. Ruteo con Valhalla."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    TextButton(onClick = { context.openExternal("https://www.openstreetmap.org/copyright") }) {
                        Text(tr("© OpenStreetMap contributors"))
                    }
                }

                if (session != null) {
                    SettingsSectionCard(title = tr("Datos de la cuenta")) {
                        Text(tr("Puedes exportar una copia de tus datos o eliminar tu cuenta definitivamente."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(8.dp))
                        OutlinedButton(
                            onClick = { vm.go(AppScreen.DangerZone) },
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Exportar datos / eliminar cuenta")) }
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
fun WhatsNewScreen(vm: NortiaViewModel) {
    val versions by vm.appVersions.collectAsState()
    val latest = versions.firstOrNull()
    val language = LocalAppLanguage.current

    LaunchedEffect(Unit) {
        if (versions.isEmpty()) vm.checkVersionsAndAnnouncements()
        vm.markLatestVersionSeen()
    }
    LaunchedEffect(latest?.id) {
        if (latest != null) vm.markVersionSeen(latest)
    }
    BackHandler { vm.go(AppScreen.SettingsAbout) }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Novedades"), onBack = { vm.go(AppScreen.SettingsAbout) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (versions.isEmpty()) {
                    Text(tr("Cargando novedades…"), color = MaterialTheme.colorScheme.onSurfaceVariant)
                } else {
                    versions.forEach { version ->
                        SettingsSectionCard(title = trf("Versión {0}", version.version)) {
                            Text(
                                try {
                                    SimpleDateFormat("d MMM yyyy", AppLocale.locale(language)).format(Date(java.time.Instant.parse(version.releasedAt).toEpochMilli()))
                                } catch (_: Exception) {
                                    version.releasedAt
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            version.localizedNotes(language).takeIf { it.isNotBlank() }?.let {
                                Spacer(Modifier.height(6.dp))
                                Text(it, style = MaterialTheme.typography.bodyMedium)
                            }
                            val changelog = version.localizedChangelog(language)
                            if (!changelog.isNullOrBlank()) {
                                Spacer(Modifier.height(8.dp))
                                Text(
                                    changelog
                                        .replace(Regex("(?m)^#{1,6}\\s*"), "")
                                        .replace("**", "")
                                        .trim(),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
fun LegalScreen(vm: NortiaViewModel) {
    val docs by vm.legalDocuments.collectAsState()
    val missing by vm.legalMissing.collectAsState()
    val loading by vm.legalLoading.collectAsState()
    val error by vm.legalError.collectAsState()
    val busy by vm.legalBusy.collectAsState()
    val session by vm.session.collectAsState()
    val language = LocalAppLanguage.current

    LaunchedEffect(Unit) { if (docs.isEmpty()) vm.loadLegal() }
    BackHandler { vm.closeLegal() }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Documentos legales"), onBack = { vm.closeLegal() }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (missing.isNotEmpty()) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.5f)),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(Modifier.padding(14.dp)) {
                            Text(tr("Documentos pendientes de aceptar"), fontWeight = FontWeight.SemiBold)
                            Text(tr("Lee los documentos actualizados y acepta para seguir usando tu cuenta."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(8.dp))
                            Button(
                                onClick = { vm.acceptLegalDocuments(missing.map { it.id }) },
                                enabled = !busy,
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr(if (busy) "Guardando…" else "Aceptar documentos pendientes")) }
                        }
                    }
                }
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                if (loading && docs.isEmpty()) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text(tr("Cargando documentos…"))
                    }
                }
                docs.forEach { doc ->
                    SettingsSectionCard(title = doc.localizedTitle(language)) {
                        Text(
                            trf("Versión {0} · vigente desde {1}", doc.version, doc.effectiveAt.take(10)),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(8.dp))
                        Text(
                            doc.localizedContent(language)
                                .replace(Regex("(?m)^#{1,6}\\s*"), "")
                                .replace("**", ""),
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                }
                if (!loading && docs.isEmpty() && error == null) {
                    Text(tr("No hay documentos legales disponibles sin conexión."),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }
}

@Composable
fun AccountDangerScreen(vm: NortiaViewModel) {
    val busy by vm.accountBusy.collectAsState()
    val error by vm.accountError.collectAsState()
    val exportUrl by vm.accountExportUrl.collectAsState()
    val session by vm.session.collectAsState()
    val context = LocalContext.current
    var confirmation by remember { mutableStateOf("") }
    var showDeleteDialog by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { vm.clearAccountFeedback() }
    BackHandler { vm.go(AppScreen.SettingsAbout) }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Exportar y eliminar cuenta"), onBack = { vm.go(AppScreen.SettingsAbout) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (session == null) {
                    Text(tr("Inicia sesión para gestionar los datos de tu cuenta."))
                    Button(onClick = { vm.go(AppScreen.Login) }) { Text(tr("Entrar")) }
                } else {
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                SettingsSectionCard(title = tr("Exportar mis datos")) {
                    Text(tr("Genera un archivo con tu perfil, lugares, fotos, recorridos y aceptaciones legales."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    Button(
                        onClick = { vm.exportAccountData() },
                        enabled = !busy,
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr(if (busy) "Preparando…" else "Preparar exportación")) }
                    exportUrl?.let { url ->
                        Spacer(Modifier.height(8.dp))
                        Text(tr("La exportación está lista y caduca pronto."), style = MaterialTheme.typography.bodySmall)
                        OutlinedButton(
                            onClick = { context.openExternal(url) },
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Abrir enlace de descarga")) }
                    }
                }

                SettingsSectionCard(title = tr("Eliminar cuenta")) {
                    Text(tr("Esta acción borra tu cuenta, lugares, fotos, recorridos y ajustes de forma permanente. No se puede deshacer."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                    Spacer(Modifier.height(8.dp))
                    OutlinedTextField(
                        value = confirmation,
                        onValueChange = { confirmation = it.uppercase().take(8) },
                        label = { Text(tr("Escribe ELIMINAR para confirmar")) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                    )
                    Spacer(Modifier.height(8.dp))
                    OutlinedButton(
                        onClick = { showDeleteDialog = true },
                        enabled = confirmation == "ELIMINAR" && !busy,
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Eliminar mi cuenta definitivamente")) }
                }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }

    if (showDeleteDialog) {
        AlertDialog(
            onDismissRequest = { if (!busy) showDeleteDialog = false },
            title = { Text(tr("¿Eliminar tu cuenta?")) },
            text = { Text(tr("Se borrarán todos tus datos y sesiones de Nortia. Esta acción es irreversible.")) },
            confirmButton = {
                TextButton(
                    onClick = {
                        showDeleteDialog = false
                        vm.deleteAccount()
                    },
                    enabled = !busy,
                ) { Text(tr("Sí, eliminar cuenta")) }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteDialog = false }, enabled = !busy) { Text(tr("Cancelar")) }
            },
        )
    }
}

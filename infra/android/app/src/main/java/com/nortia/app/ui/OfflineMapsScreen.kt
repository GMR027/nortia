package com.nortia.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.deleteAllOfflineDownloads
import com.nortia.app.deleteOfflineDownload
import com.nortia.app.downloadCurrentArea
import com.nortia.app.go
import com.nortia.app.loadOfflineRegions
import com.nortia.app.pauseOfflineDownload
import com.nortia.app.resumeOfflineDownload
import com.nortia.app.startOfflineDownload
import com.nortia.app.data.LocalOfflineRegion
import com.nortia.app.data.OfflineMapsManager
import com.nortia.app.data.OfflineRegion
import com.nortia.app.i18n.Strings
import java.util.Locale

private fun offlineStatusLabel(status: String, language: String): String = when (status) {
    "ready" -> Strings.tr(language, "Descargado")
    "downloading" -> Strings.tr(language, "Descargando")
    "paused" -> Strings.tr(language, "En pausa")
    "failed" -> Strings.tr(language, "Error")
    "queued" -> Strings.tr(language, "En cola")
    else -> status
}

@Composable
fun OfflineMapsScreen(vm: NortiaViewModel) {
    val regions by vm.offlineRegions.collectAsState()
    val localStates by vm.offlineLocal.collectAsState()
    val loading by vm.offlineLoading.collectAsState()
    val error by vm.offlineError.collectAsState()
    val bounds by vm.mapBounds.collectAsState()
    var customName by remember { mutableStateOf("") }
    var showDeleteAll by remember { mutableStateOf(false) }
    val context = androidx.compose.ui.platform.LocalContext.current
    val language = LocalAppLanguage.current

    LaunchedEffect(Unit) {
        vm.loadOfflineRegions()
    }
    BackHandler { vm.go(AppScreen.Settings) }

    val quota = remember { OfflineMapsManager.quotaBytes(context) }
    val used = localStates.values
        .filter { it.status == "downloading" || it.status == "ready" || it.status == "paused" }
        .sumOf { it.downloadedBytes.coerceAtLeast(0) }
    val remoteIds = regions.map { it.id }.toSet()
    val localOnly = localStates.values.filter { it.regionId !in remoteIds }

    Surface(Modifier.fillMaxWidth(), color = MaterialTheme.colorScheme.background) {
        SettingsSubScreen(title = tr("Mapas sin conexión"), onBack = { vm.go(AppScreen.Settings) }) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                SettingsSectionCard(title = tr("Cuota de almacenamiento")) {
                    Text(
                        trf("{0} usados de {1}", OfflineMapsManager.formatBytes(used), OfflineMapsManager.formatBytes(quota)),
                        fontWeight = FontWeight.SemiBold,
                    )
                    Spacer(Modifier.height(6.dp))
                    LinearProgressIndicator(
                        progress = { (used.toFloat() / quota.toFloat()).coerceIn(0f, 1f) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        trf("Perfil del dispositivo: {0}. Máximo por región: {1}.", OfflineMapsManager.quotaProfileLabel(context), OfflineMapsManager.formatBytes(OfflineMapsManager.MAX_REGION_BYTES)),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = { vm.loadOfflineRegions() },
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr(if (loading) "Actualizando…" else "Actualizar catálogo")) }
                        if (localStates.isNotEmpty()) {
                            OutlinedButton(
                                onClick = { showDeleteAll = true },
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr("Eliminar todas")) }
                        }
                    }
                }

                SettingsSectionCard(title = tr("Descargar zona visible del mapa")) {
                    val b = bounds
                    if (b == null) {
                        Text(tr("Ve al mapa, mueve la cámara a la zona que quieres y vuelve aquí para descargarla."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        Text(
                            String.format(
                                Locale.US,
                                "O: %.4f, %.4f · N: %.4f, %.4f",
                                b.west, b.south, b.east, b.north,
                            ),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        val estimateRegion = OfflineRegion(
                            id = "estimate",
                            slug = "estimate",
                            nameEs = customName,
                            nameEn = customName,
                            ownerId = null,
                            minLng = b.west,
                            minLat = b.south,
                            maxLng = b.east,
                            maxLat = b.north,
                            minZoom = 10,
                            maxZoom = 14,
                            version = "1",
                            sizeBytes = 0,
                            sourceUrl = null,
                            isActive = true,
                        )
                        val estimate = remember(b, customName) {
                            OfflineMapsManager.estimateRegionBytes(estimateRegion)
                        }
                        Text(
                            trf("Tamaño estimado (zoom 10–14): {0}", OfflineMapsManager.formatBytes(estimate)),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary,
                        )
                        Spacer(Modifier.height(8.dp))
                        OutlinedTextField(
                            value = customName,
                            onValueChange = { customName = it.take(60) },
                            label = { Text(tr("Nombre de la zona")) },
                            placeholder = { Text(tr("Ej. Centro de La Paz")) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                        )
                        Spacer(Modifier.height(8.dp))
                        Button(
                            onClick = {
                                vm.downloadCurrentArea(customName.ifBlank { com.nortia.app.i18n.Strings.tr("Zona visible") })
                                customName = ""
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Descargar zona visible")) }
                        Text(tr("La descarga incluye mapa vectorial, relieve y satélite dentro del recuadro visible. Mantén la app abierta mientras termina."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }

                error?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
                if (loading && regions.isEmpty()) {
                    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 8.dp)) {
                        CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text(tr("Cargando regiones…"), style = MaterialTheme.typography.bodySmall)
                    }
                }

                Text(tr("Regiones disponibles"), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)

                regions.forEach { region ->
                    OfflineRegionCard(
                        region = region,
                        local = localStates[region.id],
                        onDownload = { vm.startOfflineDownload(region) },
                        onPause = { vm.pauseOfflineDownload(region.id) },
                        onResume = { vm.resumeOfflineDownload(region) },
                        onDelete = { vm.deleteOfflineDownload(region.id) },
                    )
                }

                localOnly.forEach { local ->
                    OfflineLocalOnlyCard(
                        local = local,
                        onPause = { vm.pauseOfflineDownload(local.regionId) },
                        onDelete = { vm.deleteOfflineDownload(local.regionId) },
                    )
                }

                if (!loading && regions.isEmpty() && localOnly.isEmpty()) {
                    Text(tr("No hay regiones disponibles por ahora."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }

    if (showDeleteAll) {
        AlertDialog(
            onDismissRequest = { showDeleteAll = false },
            title = { Text(tr("¿Eliminar todos los mapas sin conexión?")) },
            text = { Text(tr("Se borrarán las descargas guardadas en este dispositivo. Podrás volver a descargarlas después.")) },
            confirmButton = {
                TextButton(onClick = {
                    showDeleteAll = false
                    vm.deleteAllOfflineDownloads()
                }) { Text(tr("Eliminar todas")) }
            },
            dismissButton = { TextButton(onClick = { showDeleteAll = false }) { Text(tr("Cancelar")) } },
        )
    }
}

@Composable
private fun OfflineRegionCard(
    region: OfflineRegion,
    local: LocalOfflineRegion?,
    onDownload: () -> Unit,
    onPause: () -> Unit,
    onResume: () -> Unit,
    onDelete: () -> Unit,
) {
    val estimate = remember(region.id) { OfflineMapsManager.estimateRegionBytes(region) }
    val status = local?.status
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(region.localizedName(LocalAppLanguage.current), fontWeight = FontWeight.SemiBold)
                    Text(
                        trf(
                            "Zoom {0}–{1} · estimado {2}",
                            region.minZoom, region.maxZoom, OfflineMapsManager.formatBytes(estimate),
                        ),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (status != null) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = when (status) {
                            "ready" -> MaterialTheme.colorScheme.primary.copy(alpha = 0.16f)
                            "failed" -> MaterialTheme.colorScheme.error.copy(alpha = 0.16f)
                            else -> MaterialTheme.colorScheme.tertiary.copy(alpha = 0.14f)
                        },
                    ) {
                        Text(
                            offlineStatusLabel(status, LocalAppLanguage.current),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
            if (local != null) {
                Spacer(Modifier.height(8.dp))
                if (local.status == "downloading") {
                    LinearProgressIndicator(
                        progress = { (local.progress / 100f).coerceIn(0f, 1f) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                val bytesText = buildString {
                    append(OfflineMapsManager.formatBytes(local.downloadedBytes))
                    if (local.status == "downloading" && local.totalBytes != null && local.totalBytes > 0) {
                        append(" ")
                        append(tr("de"))
                        append(" ")
                        append(OfflineMapsManager.formatBytes(local.totalBytes))
                    }
                    if (local.status == "downloading") append(trf(" · {0}%", local.progress))
                    if (local.status == "ready") append(tr(" · disponible sin conexión"))
                    if (local.status == "paused") append(tr(" · descargado"))
                }
                Text(bytesText, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                local.lastError?.let {
                    if (local.status == "failed") {
                        Text(tr(it), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                    }
                }
            }
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                when (status) {
                    null -> Button(onClick = onDownload, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) {
                        Text(tr("Descargar"))
                    }
                    "downloading" -> OutlinedButton(onClick = onPause, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) {
                        Text(tr("Pausar"))
                    }
                    "paused", "failed" -> Button(onClick = onResume, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) {
                        Text(tr(if (status == "failed") "Reintentar" else "Reanudar"))
                    }
                    else -> OutlinedButton(onClick = onDownload, enabled = false, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) {
                        Text(tr("Descargado"))
                    }
                }
                if (status != null) {
                    OutlinedButton(onClick = onDelete, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) {
                        Text(tr("Eliminar"))
                    }
                }
            }
        }
    }
}

@Composable
private fun OfflineLocalOnlyCard(
    local: LocalOfflineRegion,
    onPause: () -> Unit,
    onDelete: () -> Unit,
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(14.dp)) {
            Text(local.name.ifBlank { tr("Zona local") }, fontWeight = FontWeight.SemiBold)
            Text(
                trf("Zona personal guardada en este dispositivo · {0}", offlineStatusLabel(local.status, LocalAppLanguage.current)),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            if (local.status == "downloading") {
                Spacer(Modifier.height(6.dp))
                LinearProgressIndicator(
                    progress = { (local.progress / 100f).coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            Text(
                OfflineMapsManager.formatBytes(local.downloadedBytes) +
                    if (local.status == "downloading" && local.totalBytes != null && local.totalBytes > 0) {
                        " " + tr("de") + " ${OfflineMapsManager.formatBytes(local.totalBytes)}"
                    } else "",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.primary,
            )
            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                if (local.status == "downloading") {
                    OutlinedButton(onClick = onPause, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) {
                        Text(tr("Pausar"))
                    }
                }
                OutlinedButton(onClick = onDelete, modifier = Modifier.weight(1f), shape = RoundedCornerShape(12.dp)) {
                    Text(tr("Eliminar"))
                }
            }
        }
    }
}

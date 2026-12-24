package com.nortia.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.cancelRoutePackDownload
import com.nortia.app.deleteRoutePack
import com.nortia.app.downloadRoutePack
import com.nortia.app.go
import com.nortia.app.loadRoutePacks
import com.nortia.app.data.InstalledRoutePack
import com.nortia.app.data.OfflineMapsManager
import com.nortia.app.data.RoutePackCatalogEntry
import com.nortia.app.data.RoutePackDownloadState

@Composable
fun RoutePacksScreen(vm: NortiaViewModel) {
    val catalog by vm.routePackCatalog.collectAsState()
    val loading by vm.routePackCatalogLoading.collectAsState()
    val error by vm.routePackCatalogError.collectAsState()
    val installed by vm.routePackInstalled.collectAsState()
    val download by vm.routePackDownload.collectAsState()
    val context = LocalContext.current

    LaunchedEffect(Unit) { vm.loadRoutePacks() }
    BackHandler { vm.go(AppScreen.Settings) }

    val entries = remember(catalog, installed) {
        val byId = LinkedHashMap<String, RoutePackCatalogEntry>()
        catalog.forEach { byId[it.id] = it }
        installed.values.forEach { pack ->
            if (!byId.containsKey(pack.id)) byId[pack.id] = pack.toCatalogEntry()
        }
        byId.values.toList()
    }
    val freeBytes = remember(installed, download?.stage) {
        runCatching {
            val external = context.getExternalFilesDir(null)
            if (external != null) external.usableSpace else context.filesDir.usableSpace
        }.getOrDefault(0L)
    }
    val anyDownloadActive = download?.isActive == true

    SettingsSubScreen(
        title = tr("Rutas sin conexión"),
        onBack = { vm.go(AppScreen.Settings) },
    ) {
        SettingsSectionCard(title = tr("Paquetes de rutas")) {
            Text(
                tr("Descarga paquetes de Valhalla para calcular rutas sin internet. Cada paquete se verifica con SHA-256 y cubre una región."),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(8.dp))
            Text(
                trf("Paquetes instalados: {0} · Espacio libre: {1}", installed.size, OfflineMapsManager.formatBytes(freeBytes)),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Spacer(Modifier.height(10.dp))
            OutlinedButton(
                onClick = { vm.loadRoutePacks() },
                enabled = !loading,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp),
            ) {
                if (loading) {
                    CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(8.dp))
                }
                Text(tr(if (loading) "Actualizando…" else "Actualizar catálogo"))
            }
        }

        error?.let {
            Spacer(Modifier.height(8.dp))
            Text(
                it,
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodySmall,
            )
        }

        if (loading && entries.isEmpty()) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.padding(vertical = 8.dp),
            ) {
                CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(8.dp))
                Text(tr("Cargando paquetes…"), style = MaterialTheme.typography.bodySmall)
            }
        }

        entries.forEach { entry ->
            RoutePackCard(
                entry = entry,
                installed = installed[entry.id],
                download = download?.takeIf { it.packId == entry.id },
                anyDownloadActive = anyDownloadActive,
                onDownload = { vm.downloadRoutePack(entry) },
                onCancel = { vm.cancelRoutePackDownload() },
                onDelete = { vm.deleteRoutePack(entry.id) },
            )
        }

        if (!loading && entries.isEmpty()) {
            Text(
                tr("No hay paquetes de rutas disponibles por ahora."),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(top = 8.dp),
            )
        }
        Spacer(Modifier.height(24.dp))
    }
}

@Composable
private fun RoutePackCard(
    entry: RoutePackCatalogEntry,
    installed: InstalledRoutePack?,
    download: RoutePackDownloadState?,
    anyDownloadActive: Boolean,
    onDownload: () -> Unit,
    onCancel: () -> Unit,
    onDelete: () -> Unit,
) {
    val downloading = download?.isActive == true
    val failed = download?.stage == "failed"
    val installedCurrent = installed != null && installed.version == entry.version
    val updateAvailable = installed != null && installed.version != entry.version
    val name = entry.displayName(LocalAppLanguage.current == "en")

    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
    ) {
        Column(Modifier.padding(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(name, fontWeight = FontWeight.SemiBold)
                    Text(
                        trf(
                            "Versión {0} · {1}",
                            entry.version,
                            OfflineMapsManager.formatBytes(entry.sizeBytes),
                        ),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                when {
                    installedCurrent -> Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.primary.copy(alpha = 0.16f),
                    ) {
                        Text(
                            tr("Instalado"),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                    updateAvailable -> Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.tertiary.copy(alpha = 0.16f),
                    ) {
                        Text(
                            tr("Actualización disponible"),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }

            val state = download
            if (state != null && state.isActive) {
                Spacer(Modifier.height(8.dp))
                if (state.stage == "downloading") {
                    LinearProgressIndicator(
                        progress = { ((state.progress ?: 0) / 100f).coerceIn(0f, 1f) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                } else {
                    LinearProgressIndicator(modifier = Modifier.fillMaxWidth())
                }
                Spacer(Modifier.height(4.dp))
                val progressText = if (state.stage == "downloading") {
                    trf("Descargando… {0}%", state.progress ?: 0) +
                        " · " + OfflineMapsManager.formatBytes(state.downloadedBytes)
                } else {
                    tr("Extrayendo y verificando…")
                }
                Text(
                    progressText,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            if (failed) {
                Spacer(Modifier.height(8.dp))
                Text(
                    download?.error ?: tr("No pudimos descargar el paquete de rutas."),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                )
            }

            Spacer(Modifier.height(10.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                when {
                    downloading -> OutlinedButton(
                        onClick = onCancel,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Cancelar")) }

                    failed -> {
                        Button(
                            onClick = onDownload,
                            enabled = !anyDownloadActive,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Reintentar")) }
                        if (installed != null) {
                            OutlinedButton(
                                onClick = onDelete,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr("Eliminar")) }
                        }
                    }

                    installedCurrent -> OutlinedButton(
                        onClick = onDelete,
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Eliminar")) }

                    updateAvailable -> {
                        Button(
                            onClick = onDownload,
                            enabled = !anyDownloadActive,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Actualizar")) }
                        OutlinedButton(
                            onClick = onDelete,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Eliminar")) }
                    }

                    else -> {
                        Button(
                            onClick = onDownload,
                            enabled = !anyDownloadActive,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Text(trf("Descargar ({0})", OfflineMapsManager.formatBytes(entry.sizeBytes)))
                        }
                        if (installed != null) {
                            OutlinedButton(
                                onClick = onDelete,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr("Eliminar")) }
                        }
                    }
                }
            }
        }
    }
}

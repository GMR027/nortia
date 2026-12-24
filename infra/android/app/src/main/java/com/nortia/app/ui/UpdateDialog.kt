package com.nortia.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.nortia.app.NortiaViewModel
import com.nortia.app.showMessage
import com.nortia.app.data.AppUpdateInfo
import com.nortia.app.data.UpdateDownloadState
import com.nortia.app.update.UpdateManager
import java.io.File

@Composable
fun UpdateDialog(
    vm: NortiaViewModel,
    info: AppUpdateInfo?,
    required: Boolean,
    checking: Boolean,
    checkError: String?,
    onDismiss: () -> Unit,
    onRetry: () -> Unit,
    onDownload: (AppUpdateInfo) -> Unit,
) {
    val context = LocalContext.current
    val language = LocalAppLanguage.current
    val downloadState by UpdateManager.state.collectAsState()
    val installerError = tr("No pudimos abrir el instalador.")
    val canInstall = UpdateManager.canInstall(context)

    val installLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) {
        if (UpdateManager.canInstall(context)) {
            if (!UpdateManager.installApk(context)) vm.showMessage(installerError)
        }
    }

    fun launchInstall() {
        if (UpdateManager.canInstall(context)) {
            if (!UpdateManager.installApk(context)) vm.showMessage(installerError)
        } else {
            installLauncher.launch(UpdateManager.unknownSourcesIntent(context))
        }
    }

    val downloading = downloadState as? UpdateDownloadState.Downloading
    val verifying = downloadState as? UpdateDownloadState.Verifying
    val ready = downloadState as? UpdateDownloadState.Ready
    val failed = downloadState as? UpdateDownloadState.Failed
    val downloadingMatch = info != null && downloading?.versionCode == info.versionCode
    val verifyingMatch = info != null && verifying?.versionCode == info.versionCode
    val readyMatch = info != null && ready?.info?.versionCode == info.versionCode &&
        ready.filePath.isNotBlank() && File(ready.filePath).exists()
    val failedMatch = info != null && failed?.versionCode == info.versionCode

    AlertDialog(
        onDismissRequest = { if (!required) onDismiss() },
        title = {
            Text(tr(if (required) "Actualización obligatoria" else "Actualización disponible"))
        },
        text = {
            Column(
                modifier = Modifier
                    .heightIn(max = 420.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (info != null) {
                    Text(
                        trf("Nortia {0} · versión {1}", info.version, info.versionCode),
                        style = MaterialTheme.typography.titleSmall,
                    )
                    Text(
                        trf("Tamaño de la descarga: {0}", UpdateManager.formatSize(info.sizeBytes)),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Text(
                        tr(
                            if (required) {
                                "Tu versión ya no es compatible. Instala esta actualización para seguir usando Nortia."
                            } else {
                                "Hay una nueva versión lista para instalar. Puedes actualizar ahora o hacerlo más tarde."
                            },
                        ),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                    info.localizedNotes(language).takeIf { it.isNotBlank() }?.let { notes ->
                        Text(notes, style = MaterialTheme.typography.bodySmall)
                    }
                    info.localizedChangelog(language)
                        ?.replace(Regex("(?m)^#{1,6}\\s*"), "")
                        ?.replace("**", "")
                        ?.trim()
                        ?.takeIf { it.isNotBlank() }
                        ?.let { changelog ->
                            Text(
                                changelog,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                } else {
                    Text(
                        tr(if (checking) "Comprobando actualizaciones…" else "Buscando actualizaciones…"),
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }

                if (checking && info != null) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text(tr("Comprobando actualizaciones…"), style = MaterialTheme.typography.bodySmall)
                    }
                }

                checkError?.takeIf { it.isNotBlank() }?.let { error ->
                    Text(
                        tr(error),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }

                if (downloadingMatch && downloading != null) {
                    Text(
                        trf(
                            "Descargando actualización… {0}%",
                            (downloading.fraction * 100f).toInt().coerceIn(0, 99),
                        ),
                        style = MaterialTheme.typography.bodySmall,
                    )
                    LinearProgressIndicator(
                        progress = { downloading.fraction },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Text(
                        trf(
                            "{0} de {1}",
                            UpdateManager.formatSize(downloading.downloadedBytes),
                            UpdateManager.formatSize(downloading.totalBytes),
                        ),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                } else if (verifyingMatch) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(16.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text(tr("Verificando integridad y firma del APK…"), style = MaterialTheme.typography.bodySmall)
                    }
                } else if (readyMatch) {
                    Text(
                        tr("Descarga verificada y lista para instalar."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    if (!canInstall) {
                        Text(
                            tr("Android pedirá permiso para instalar apps desconocidas desde Nortia."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                } else if (failedMatch && failed != null) {
                    Text(
                        tr(failed.error),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            }
        },
        confirmButton = {
            when {
                readyMatch -> {
                    Button(onClick = { launchInstall() }) {
                        Text(tr("Instalar actualización"))
                    }
                }
                info != null && checkError != null && !checking -> {
                    Button(onClick = onRetry) { Text(tr("Reintentar")) }
                }
                info != null && failedMatch && !checking -> {
                    Button(onClick = { onDownload(info) }) { Text(tr("Reintentar descarga")) }
                }
                info != null && (downloadingMatch || verifyingMatch) -> {
                    Button(onClick = {}, enabled = false) {
                        Text(tr(if (verifyingMatch) "Verificando…" else "Descargando…"))
                    }
                }
                info != null && checking -> {
                    Button(onClick = {}, enabled = false) { Text(tr("Comprobando…")) }
                }
                info != null -> {
                    Button(onClick = { onDownload(info) }) {
                        Text(tr(if (required) "Actualizar ahora" else "Actualizar"))
                    }
                }
                checkError != null && !checking -> {
                    Button(onClick = onRetry) { Text(tr("Reintentar")) }
                }
                else -> {
                    Button(onClick = {}, enabled = false) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp)
                            Spacer(Modifier.width(6.dp))
                            Text(tr("Comprobando…"))
                        }
                    }
                }
            }
        },
        dismissButton = {
            if (!required) {
                TextButton(onClick = onDismiss) {
                    Text(tr(if (info != null && readyMatch.not() && !checking) "Más tarde" else "Cerrar"))
                }
            }
        },
    )
}

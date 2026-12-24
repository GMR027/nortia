package com.nortia.app.ui

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import com.nortia.app.NortiaViewModel
import com.nortia.app.signOut
import com.nortia.app.data.TrackRecorderStatus

/** Cerrar sesión borra lo que no se ha subido: se avisa de qué se perdería. */
@Composable
fun SignOutDialog(vm: NortiaViewModel, onDismiss: () -> Unit) {
    val pending by vm.pendingSyncCount.collectAsState()
    val recording by vm.recordingState.collectAsState()
    val warnings = listOfNotNull(
        tr("Se descartará el recorrido que estás grabando.")
            .takeIf { recording.status != TrackRecorderStatus.IDLE },
        trf("Se perderán {0} cambios que aún no se han sincronizado.", pending).takeIf { pending > 0 },
        tr("Se quitarán de este dispositivo tus lugares y recorridos. Los que ya están en tu cuenta se conservan."),
    )
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(tr("¿Cerrar sesión?")) },
        text = { Text(warnings.joinToString("\n\n")) },
        confirmButton = {
            TextButton(onClick = {
                onDismiss()
                vm.signOut()
            }) { Text(tr("Cerrar sesión")) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(tr("Cancelar")) } },
    )
}

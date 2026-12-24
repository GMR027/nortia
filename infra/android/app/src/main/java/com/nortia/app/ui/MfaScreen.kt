package com.nortia.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.nortia.app.NortiaViewModel
import com.nortia.app.cancelMfa
import com.nortia.app.verifyMfaCode
import com.nortia.app.verifyMfaRecoveryCode

@Composable
fun MfaScreen(vm: NortiaViewModel) {
    val loading by vm.authLoading.collectAsState()
    val error by vm.authError.collectAsState()
    val pending by vm.pendingMfaSession.collectAsState()
    var code by remember { mutableStateOf("") }
    var recoveryMode by remember { mutableStateOf(false) }
    BackHandler { vm.cancelMfa() }

    AuthFrame(
        title = tr("Verificación en dos pasos"),
        subtitle = trf("Protege tu cuenta {0}. Escribe el código de 6 dígitos de tu app de autenticación.", pending?.email.orEmpty()),
        onBack = { vm.cancelMfa() },
    ) {
        AuthError(error)
        OutlinedTextField(
            value = code,
            onValueChange = { code = it.take(if (recoveryMode) 32 else 6) },
            label = { Text(tr(if (recoveryMode) "Código de respaldo" else "Código de 6 dígitos")) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = if (recoveryMode) KeyboardType.Text else KeyboardType.NumberPassword),
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
        )
        Spacer(Modifier.height(14.dp))
        Button(
            onClick = {
                if (recoveryMode) vm.verifyMfaRecoveryCode(code) else vm.verifyMfaCode(code)
            },
            enabled = !loading && code.isNotBlank(),
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            if (loading) CircularProgressIndicator(modifier = Modifier.height(20.dp), strokeWidth = 2.dp)
            else Text(tr(if (recoveryMode) "Verificar código de respaldo" else "Verificar y entrar"))
        }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            onClick = {
                recoveryMode = !recoveryMode
                code = ""
            },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth().height(50.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            Text(tr(if (recoveryMode) "Usar app de autenticación" else "Usar un código de respaldo"))
        }
        Spacer(Modifier.height(8.dp))
        TextButton(
            onClick = { vm.cancelMfa() },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(tr("Volver e iniciar sesión con otra cuenta"))
        }
        Text(tr("Si perdiste tu app de autenticación y tus códigos de respaldo, no podrás entrar hasta contactar a soporte."),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

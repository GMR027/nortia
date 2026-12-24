package com.nortia.app.ui

import android.graphics.Bitmap
import android.graphics.Color as AndroidColor
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.cancelTotpEnrollment
import com.nortia.app.clearSecurityFeedback
import com.nortia.app.confirmTotpEnrollment
import com.nortia.app.disableTotp
import com.nortia.app.generateRecoveryCodes
import com.nortia.app.go
import com.nortia.app.hideRecoveryCodes
import com.nortia.app.loadSecurity
import com.nortia.app.regenerateRecoveryCodes
import com.nortia.app.startTotpEnrollment
import com.nortia.app.unenrollRecoveryCodes
import com.nortia.app.data.SessionInfo
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

private fun qrBitmap(content: String, size: Int = 512): Bitmap? {
    return try {
        val hints = mapOf(
            EncodeHintType.MARGIN to 1,
            EncodeHintType.CHARACTER_SET to "UTF-8",
        )
        val matrix = QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, size, size, hints)
        val pixels = IntArray(size * size)
        for (y in 0 until size) {
            for (x in 0 until size) {
                pixels[y * size + x] = if (matrix[x, y]) AndroidColor.BLACK else AndroidColor.WHITE
            }
        }
        Bitmap.createBitmap(pixels, size, size, Bitmap.Config.ARGB_8888)
    } catch (_: Exception) {
        null
    }
}

private fun formatSessionDate(value: String?): String {
    if (value.isNullOrBlank()) return "—"
    return try {
        val instant = try {
            Instant.parse(value)
        } catch (_: Exception) {
            java.time.OffsetDateTime.parse(value).toInstant()
        }
        DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", AppLocale.locale())
            .withZone(ZoneId.systemDefault())
            .format(instant)
    } catch (_: Exception) {
        value
    }
}

private fun describeSession(session: SessionInfo): String {
    val ua = session.userAgent.orEmpty()
    return when {
        ua.contains("Android", true) -> Strings.tr("Dispositivo Android")
        ua.contains("iPhone", true) -> "iPhone"
        ua.contains("Windows", true) -> "Windows"
        ua.contains("Macintosh", true) -> "Mac"
        ua.isBlank() -> Strings.tr("Sesión web")
        else -> ua.take(48)
    }
}

@Composable
fun SecurityScreen(vm: NortiaViewModel) {
    val loading by vm.securityLoading.collectAsState()
    val error by vm.securityError.collectAsState()
    val notice by vm.securityNotice.collectAsState()
    val account by vm.account.collectAsState()
    val factors by vm.mfaFactors.collectAsState()
    val enrollment by vm.mfaEnrollment.collectAsState()
    val recovery by vm.recoveryStatus.collectAsState()
    val recoveryCodes by vm.recoveryCodes.collectAsState()
    val sessions by vm.sessions.collectAsState()
    val session by vm.session.collectAsState()

    var confirmDisable by remember { mutableStateOf(false) }
    var disableCode by remember { mutableStateOf("") }
    var confirmCloseSessions by remember { mutableStateOf(false) }
    var confirmDeleteCodes by remember { mutableStateOf(false) }
    var confirmRegenerate by remember { mutableStateOf(false) }
    var totpCode by remember { mutableStateOf("") }

    val verifiedTotp = factors.firstOrNull { it.factorType == "totp" && it.status == "verified" }
    val hasRecoveryFactor = factors.any { it.factorType == "recovery_code" && it.status == "verified" }

    LaunchedEffect(Unit) {
        vm.clearSecurityFeedback()
        vm.loadSecurity()
    }
    BackHandler { vm.go(AppScreen.Settings) }

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(Modifier.fillMaxSize().navigationBarsPadding()) {
            Row(
                modifier = Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                IconButton(onClick = { vm.go(AppScreen.Settings) }) {
                    Icon(Icons.Default.ArrowBack, contentDescription = tr("Volver"))
                }
                Text(tr("Seguridad"), style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                if (loading) CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.dp)
            }
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                error?.let {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.error.copy(alpha = 0.14f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.5f)),
                    ) { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(12.dp)) }
                }
                notice?.let {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.primary.copy(alpha = 0.12f),
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.4f)),
                    ) { Text(it, modifier = Modifier.padding(12.dp)) }
                }

                if (recoveryCodes.isNotEmpty()) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.5f)),
                    ) {
                        Column(Modifier.padding(14.dp)) {
                            Text(tr("Guarda tus códigos de respaldo"), fontWeight = FontWeight.SemiBold)
                            Text(tr("Cada código sirve una sola vez. No volverán a mostrarse."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(10.dp))
                            recoveryCodes.chunked(2).forEach { row ->
                                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    row.forEach { code ->
                                        val formatted = code.chunked(4).joinToString("-")
                                        Text(
                                            formatted,
                                            fontFamily = FontFamily.Monospace,
                                            fontSize = 14.sp,
                                            modifier = Modifier.weight(1f).padding(vertical = 3.dp),
                                        )
                                    }
                                    if (row.size == 1) Spacer(Modifier.weight(1f))
                                }
                            }
                            Spacer(Modifier.height(8.dp))
                            OutlinedButton(onClick = { vm.hideRecoveryCodes() }) { Text(tr("Ya los guardé")) }
                        }
                    }
                }

                // App de autenticación (TOTP)
                SettingsSectionCard(title = tr("Verificación en dos pasos (TOTP)")) {
                    Text(tr("Usa una app de autenticación como Aegis, Ente Auth o Google Authenticator para generar códigos de 6 dígitos."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(10.dp))
                    if (verifiedTotp != null) {
                        Text(tr("Estado: activa"), color = MaterialTheme.colorScheme.primary, fontWeight = FontWeight.SemiBold)
                        Text(
                            trf("Cuenta: {0}", account?.email ?: session?.email.orEmpty()),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Spacer(Modifier.height(10.dp))
                        OutlinedButton(
                            onClick = {
                                disableCode = ""
                                confirmDisable = true
                            },
                            enabled = !loading,
                            modifier = Modifier.fillMaxWidth(),
                        ) { Text(tr("Desactivar verificación en dos pasos")) }
                    } else if (enrollment != null) {
                        Text(tr("Escanea este código con tu app de autenticación:"), fontWeight = FontWeight.Medium)
                        Spacer(Modifier.height(8.dp))
                        val uri = enrollment!!.uri?.takeIf { it.isNotBlank() }
                            ?: "otpauth://totp/Nortia:${account?.email ?: session?.email.orEmpty()}?secret=${enrollment!!.secret}&issuer=Nortia&algorithm=SHA1&digits=6&period=30"
                        val bmp = remember(enrollment!!.factorId, uri) { qrBitmap(uri) }
                        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                            if (bmp != null) {
                                Surface(shape = RoundedCornerShape(12.dp), color = androidx.compose.ui.graphics.Color.White) {
                                    Image(
                                        bitmap = bmp.asImageBitmap(),
                                        contentDescription = tr("Código QR para configurar TOTP"),
                                        modifier = Modifier.padding(8.dp).size(210.dp),
                                    )
                                }
                            } else {
                                Text(tr("No pudimos dibujar el QR; usa la clave manual."))
                            }
                        }
                        Spacer(Modifier.height(8.dp))
                        Text(tr("Clave manual:"), style = MaterialTheme.typography.labelLarge)
                        Text(
                            enrollment!!.secret.chunked(4).joinToString(" "),
                            fontFamily = FontFamily.Monospace,
                            fontSize = 14.sp,
                        )
                        Spacer(Modifier.height(10.dp))
                        OutlinedTextField(
                            value = totpCode,
                            onValueChange = { value -> totpCode = value.filter { it.isDigit() }.take(6) },
                            label = { Text(tr("Código de 6 dígitos")) },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(
                                onClick = { vm.confirmTotpEnrollment(totpCode) },
                                enabled = !loading && totpCode.length == 6,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr("Activar")) }
                            OutlinedButton(
                                onClick = {
                                    totpCode = ""
                                    vm.cancelTotpEnrollment()
                                },
                                enabled = !loading,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr("Cancelar")) }
                        }
                    } else {
                        Button(
                            onClick = { vm.startTotpEnrollment() },
                            enabled = !loading,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp),
                        ) { Text(tr("Activar app de autenticación")) }
                    }
                }

                // Códigos de respaldo
                SettingsSectionCard(title = tr("Códigos de respaldo")) {
                    Text(tr("Sirven para entrar si pierdes tu app de autenticación. Cada código se usa una sola vez."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(8.dp))
                    val status = recovery
                    Text(
                        when {
                            status != null -> trf("Quedan {0} de {1} códigos.", status.second, status.first)
                            else -> tr("Aún no tienes códigos de respaldo.")
                        },
                        fontWeight = FontWeight.Medium,
                    )
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        Button(
                            onClick = {
                                if (hasRecoveryFactor) confirmRegenerate = true else vm.generateRecoveryCodes()
                            },
                            enabled = !loading && verifiedTotp != null,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(12.dp),
                        ) {
                            Text(tr(if (hasRecoveryFactor) "Regenerar códigos" else "Generar códigos"))
                        }
                        if (hasRecoveryFactor) {
                            OutlinedButton(
                                onClick = { confirmDeleteCodes = true },
                                enabled = !loading,
                                modifier = Modifier.weight(1f),
                                shape = RoundedCornerShape(12.dp),
                            ) { Text(tr("Eliminar")) }
                        }
                    }
                    if (verifiedTotp == null) {
                        Text(tr("Primero activa la app de autenticación para poder generar códigos."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 8.dp),
                        )
                    }
                }

                // Sesiones
                SettingsSectionCard(title = tr("Sesiones abiertas")) {
                    if (sessions.isEmpty()) {
                        Text(tr("No hay información de sesiones disponible."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        sessions.forEachIndexed { index, item ->
                            Column(Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        if (item.isCurrent) tr("Esta sesión") else describeSession(item),
                                        fontWeight = FontWeight.Medium,
                                        modifier = Modifier.weight(1f),
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    if (item.isCurrent) {
                                        Text(tr("Actual"),
                                            color = MaterialTheme.colorScheme.primary,
                                            style = MaterialTheme.typography.labelMedium,
                                        )
                                    }
                                }
                                Text(
                                    trf("Última actividad: {0}", formatSessionDate(item.updatedAt ?: item.createdAt)) +
                                        (item.aal?.let { " · $it" } ?: ""),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            if (index != sessions.lastIndex) HorizontalDivider()
                        }
                    }
                    Spacer(Modifier.height(10.dp))
                    OutlinedButton(
                        onClick = { confirmCloseSessions = true },
                        enabled = !loading && sessions.isNotEmpty(),
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Cerrar todas las sesiones")) }
                }

                Spacer(Modifier.height(24.dp))
            }
        }
    }

    if (confirmDisable) {
        AlertDialog(
            onDismissRequest = { if (!loading) confirmDisable = false },
            title = { Text(tr("Desactivar verificación en dos pasos")) },
            text = {
                Column {
                    Text(tr("Escribe tu código actual de 6 dígitos para confirmar."))
                    Spacer(Modifier.height(10.dp))
                    OutlinedTextField(
                        value = disableCode,
                        onValueChange = { value ->
                            disableCode = value.filter { it.isDigit() }.take(6)
                        },
                        label = { Text(tr("Código actual")) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    )
                }
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        if (disableCode.length == 6) {
                            vm.disableTotp(disableCode)
                            confirmDisable = false
                        }
                    },
                    enabled = !loading && disableCode.length == 6,
                ) { Text(tr("Desactivar")) }
            },
            dismissButton = {
                TextButton(onClick = { confirmDisable = false }, enabled = !loading) { Text(tr("Cancelar")) }
            },
        )
    }

    if (confirmRegenerate) {
        AlertDialog(
            onDismissRequest = { confirmRegenerate = false },
            title = { Text(tr("¿Regenerar códigos de respaldo?")) },
            text = { Text(tr("Los códigos anteriores dejarán de funcionar de inmediato.")) },
            confirmButton = {
                TextButton(onClick = {
                    confirmRegenerate = false
                    vm.regenerateRecoveryCodes()
                }) { Text(tr("Regenerar")) }
            },
            dismissButton = {
                TextButton(onClick = { confirmRegenerate = false }) { Text(tr("Cancelar")) }
            },
        )
    }

    if (confirmDeleteCodes) {
        AlertDialog(
            onDismissRequest = { confirmDeleteCodes = false },
            title = { Text(tr("¿Eliminar códigos de respaldo?")) },
            text = { Text(tr("Si pierdes tu app de autenticación no podrás usar códigos de respaldo.")) },
            confirmButton = {
                TextButton(onClick = {
                    confirmDeleteCodes = false
                    vm.unenrollRecoveryCodes()
                }) { Text(tr("Eliminar")) }
            },
            dismissButton = {
                TextButton(onClick = { confirmDeleteCodes = false }) { Text(tr("Cancelar")) }
            },
        )
    }

    if (confirmCloseSessions) {
        AlertDialog(
            onDismissRequest = { confirmCloseSessions = false },
            title = { Text(tr("¿Cerrar todas las sesiones?")) },
            text = { Text(tr("Se cerrará tu sesión en este y todos los dispositivos. Tendrás que volver a entrar.")) },
            confirmButton = {
                TextButton(onClick = {
                    confirmCloseSessions = false
                    vm.signOutEverywhere()
                }) { Text(tr("Cerrar todas")) }
            },
            dismissButton = {
                TextButton(onClick = { confirmCloseSessions = false }) { Text(tr("Cancelar")) }
            },
        )
    }
}

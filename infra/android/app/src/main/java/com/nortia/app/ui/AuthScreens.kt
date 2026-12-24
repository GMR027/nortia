package com.nortia.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.finishOnboarding
import com.nortia.app.go
import com.nortia.app.resendVerification
import com.nortia.app.resetPassword
import com.nortia.app.setLocationConsent
import com.nortia.app.signIn
import com.nortia.app.signUp
import com.nortia.app.data.AppConfig

@Composable
fun AuthFrame(
    title: String,
    subtitle: String,
    onBack: (() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp, vertical = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 460.dp),
            ) {
                if (onBack != null) {
                    TextButton(onClick = onBack, modifier = Modifier.padding(bottom = 8.dp)) {
                        Text(tr("← Volver"))
                    }
                }
                Text(tr("Nortia"),
                    style = MaterialTheme.typography.headlineSmall,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.height(14.dp))
                Text(title, style = MaterialTheme.typography.headlineLarge)
                Spacer(Modifier.height(8.dp))
                Text(
                    subtitle,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(20.dp))
                content()
            }
        }
    }
}

@Composable
fun AuthError(text: String?) {
    if (text.isNullOrBlank()) return
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(bottom = 12.dp),
        shape = RoundedCornerShape(10.dp),
        color = MaterialTheme.colorScheme.error.copy(alpha = 0.14f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.5f)),
    ) {
        Text(
            text,
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.padding(12.dp),
        )
    }
}

@Composable
fun LoginScreen(vm: NortiaViewModel) {
    val loading by vm.authLoading.collectAsState()
    val error by vm.authError.collectAsState()
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    BackHandler { vm.go(AppScreen.Map) }

    AuthFrame(
        title = tr("Entra a Nortia"),
        subtitle = tr("Inicia sesión para guardar tus lugares, fotos y rutas."),
        onBack = { vm.go(AppScreen.Map) },
    ) {
        AuthError(error)
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text(tr("Correo electrónico")) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
        )
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text(tr("Contraseña")) },
            singleLine = true,
            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            TextButton(onClick = { showPassword = !showPassword }) {
                Text(tr(if (showPassword) "Ocultar contraseña" else "Mostrar contraseña"))
            }
            Spacer(Modifier.weight(1f))
            TextButton(onClick = { vm.resetPassword(email) }, enabled = !loading) {
                Text(tr("¿Olvidaste tu contraseña?"))
            }
        }
        Button(
            onClick = { vm.signIn(email, password) },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            if (loading) {
                CircularProgressIndicator(modifier = Modifier.height(20.dp), strokeWidth = 2.dp)
            } else {
                Text(tr("Entrar"))
            }
        }
        Spacer(Modifier.height(10.dp))
        OutlinedButton(
            onClick = { vm.go(AppScreen.Register) },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            Text(tr("Crear cuenta"))
        }
        Spacer(Modifier.height(8.dp))
        TextButton(
            onClick = { vm.go(AppScreen.Map) },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(tr("Seguir explorando el mapa"))
        }
    }
}

@Composable
fun RegisterScreen(vm: NortiaViewModel) {
    val loading by vm.authLoading.collectAsState()
    val error by vm.authError.collectAsState()
    val context = LocalContext.current
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var accepted by remember { mutableStateOf(false) }
    var showPassword by remember { mutableStateOf(false) }
    BackHandler { vm.go(AppScreen.Login) }

    AuthFrame(
        title = tr("Crea tu cuenta"),
        subtitle = tr("Guarda tus lugares y sincroniza tu información en todos tus dispositivos."),
        onBack = { vm.go(AppScreen.Login) },
    ) {
        AuthError(error)
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text(tr("Correo electrónico")) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
        )
        Spacer(Modifier.height(10.dp))
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text(tr("Contraseña")) },
            supportingText = { Text(tr("Al menos 10 caracteres, una mayúscula y un número.")) },
            singleLine = true,
            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(12.dp),
        )
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextButton(onClick = { showPassword = !showPassword }) {
                Text(tr(if (showPassword) "Ocultar contraseña" else "Mostrar contraseña"))
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Checkbox(checked = accepted, onCheckedChange = { accepted = it })
            Column(Modifier.weight(1f)) {
                Text(tr("He leído y acepto los términos, la privacidad, las cookies y el aviso legal."),
                    style = MaterialTheme.typography.bodySmall,
                )
                TextButton(
                    onClick = { context.openExternal("${AppConfig.PUBLIC_URL}/legal/terms") },
                    modifier = Modifier.height(34.dp),
                ) {
                    Text(tr("Ver documentos legales"))
                }
            }
        }
        Spacer(Modifier.height(8.dp))
        Button(
            onClick = { vm.signUp(email, password, accepted) },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            if (loading) {
                CircularProgressIndicator(modifier = Modifier.height(20.dp), strokeWidth = 2.dp)
            } else {
                Text(tr("Crear cuenta"))
            }
        }
        Spacer(Modifier.height(8.dp))
        TextButton(
            onClick = { vm.go(AppScreen.Login) },
            modifier = Modifier.fillMaxWidth(),
        ) {
            Text(tr("Ya tengo cuenta"))
        }
    }
}

@Composable
fun VerifyScreen(vm: NortiaViewModel) {
    val email by vm.pendingEmail.collectAsState()
    val loading by vm.authLoading.collectAsState()
    val error by vm.authError.collectAsState()
    BackHandler { vm.go(AppScreen.Login) }
    AuthFrame(
        title = tr("Revisa tu correo"),
        subtitle = trf("Te enviamos un enlace de verificación a {0}. Ábrelo para activar tu cuenta y después inicia sesión.", email.ifBlank { tr("tu correo") }),
        onBack = { vm.go(AppScreen.Login) },
    ) {
        AuthError(error)
        Text(tr("Si no lo encuentras, revisa la carpeta de spam o reenvíalo."),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
        )
        Spacer(Modifier.height(16.dp))
        Button(
            onClick = { vm.resendVerification() },
            enabled = !loading,
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            if (loading) CircularProgressIndicator(modifier = Modifier.height(20.dp), strokeWidth = 2.dp)
            else Text(tr("Reenviar correo"))
        }
        Spacer(Modifier.height(8.dp))
        OutlinedButton(
            onClick = { vm.go(AppScreen.Login) },
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            Text(tr("Ir a iniciar sesión"))
        }
    }
}

@Composable
fun OnboardingScreen(vm: NortiaViewModel) {
    val consent by vm.locationConsent.collectAsState()
    BackHandler { vm.finishOnboarding() }
    AuthFrame(
        title = tr("Bienvenido a Nortia"),
        subtitle = tr("Mapas y navegación simples, con datos libres de OpenStreetMap."),
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        ) {
            Column(Modifier.padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(tr("Ubicación"), style = MaterialTheme.typography.titleMedium)
                        Text(tr("Con tu ubicación puedo centrar el mapa y mostrarte tu ciudad. Si prefieres, puedes usar el mapa sin ella."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(
                        checked = consent,
                        onCheckedChange = { vm.setLocationConsent(it) },
                    )
                }
            }
        }
        Spacer(Modifier.height(12.dp))
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        ) {
            Column(Modifier.padding(14.dp)) {
                Text(tr("Material 3 Nortia"), style = MaterialTheme.typography.titleMedium)
                Text(tr("La app usa componentes nativos de Android con la paleta de Nortia. Puedes cambiar el estilo del mapa y la privacidad en Ajustes."),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        Spacer(Modifier.height(18.dp))
        Button(
            onClick = { vm.finishOnboarding() },
            modifier = Modifier.fillMaxWidth().height(52.dp),
            shape = RoundedCornerShape(12.dp),
        ) {
            Text(tr("Empezar a explorar"))
        }
    }
}

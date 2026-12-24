package com.nortia.app.ui

import android.graphics.Color as AndroidColor
import android.graphics.Paint
import android.graphics.Typeface
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.deleteMapColorProfile
import com.nortia.app.duplicateMapColorProfile
import com.nortia.app.go
import com.nortia.app.saveMapColorProfile
import com.nortia.app.setMapColorProfile
import com.nortia.app.data.MapColorProfile
import com.nortia.app.data.MapColorProfiles
import com.nortia.app.data.MapColorToken
import java.time.Instant
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToInt

private fun mapHexColor(hex: String, fallback: Color): Color = try {
    Color(AndroidColor.parseColor(hex))
} catch (_: Exception) {
    fallback
}

private fun hexForHsv(h: Float, s: Float, v: Float): String =
    String.format(Locale.US, "#%06X", 0xFFFFFF and AndroidColor.HSVToColor(floatArrayOf(h, s, v)))

@Composable
internal fun MapPalettePreview(
    profile: MapColorProfile,
    modifier: Modifier = Modifier,
) {
    val background = mapHexColor(profile.effectiveColor("background"), Color(0xFFE8E6DF))
    val water = mapHexColor(profile.effectiveColor("water"), Color(0xFF9FC4D4))
    val park = mapHexColor(profile.effectiveColor("park"), Color(0xFFDCE7CF))
    val residential = mapHexColor(profile.effectiveColor("residential"), Color(0xFFEFEDE6))
    val building = mapHexColor(profile.effectiveColor("building"), Color(0xFFD8D3C7))
    val roadMajor = mapHexColor(profile.effectiveColor("roadMajor"), Color(0xFFF2C200))
    val roadMajorCasing = mapHexColor(profile.effectiveColor("roadMajorCasing"), Color(0xFFB88900))
    val roadSecondary = mapHexColor(profile.effectiveColor("roadSecondary"), Color(0xFFD9C393))
    val roadMinor = mapHexColor(profile.effectiveColor("roadMinor"), Color(0xFFDCDCDC))
    val label = mapHexColor(profile.effectiveColor("labelPlace"), Color(0xFF2E2E2E))
    val halo = mapHexColor(profile.effectiveColor("labelHalo"), Color.White)
    val route = mapHexColor(profile.routeColorOverride() ?: "#1D4ED8", Color(0xFF1D4ED8))
    val sampleLabel = tr("Nortia")

    Canvas(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .background(background),
    ) {
        val w = size.width
        val h = size.height
        if (w <= 0f || h <= 0f) return@Canvas
        drawRect(background)

        // Agua a la derecha
        drawRoundRect(
            color = water,
            topLeft = Offset(w * 0.72f, -h * 0.2f),
            size = Size(w * 0.42f, h * 1.4f),
            cornerRadius = CornerRadius(w * 0.08f),
        )
        // Barrio residencial y parque
        drawRoundRect(
            color = residential,
            topLeft = Offset(w * 0.04f, h * 0.42f),
            size = Size(w * 0.44f, h * 0.5f),
            cornerRadius = CornerRadius(w * 0.025f),
        )
        drawRoundRect(
            color = park,
            topLeft = Offset(w * 0.06f, h * 0.08f),
            size = Size(w * 0.24f, h * 0.28f),
            cornerRadius = CornerRadius(w * 0.025f),
        )
        // Edificios
        for (i in 0 until 4) {
            drawRoundRect(
                color = building,
                topLeft = Offset(w * (0.08f + i * 0.095f), h * 0.5f),
                size = Size(w * 0.065f, h * 0.3f),
                cornerRadius = CornerRadius(w * 0.012f),
            )
        }
        // Calles menores y secundarias
        drawLine(roadMinor, Offset(0f, h * 0.78f), Offset(w, h * 0.68f), strokeWidth = h * 0.045f, cap = StrokeCap.Round)
        drawLine(roadMinor, Offset(w * 0.3f, 0f), Offset(w * 0.2f, h), strokeWidth = h * 0.04f, cap = StrokeCap.Round)
        drawLine(roadSecondary, Offset(w * 0.55f, 0f), Offset(w * 0.45f, h), strokeWidth = h * 0.07f, cap = StrokeCap.Round)
        // Vía principal con contorno
        drawLine(roadMajorCasing, Offset(0f, h * 0.36f), Offset(w, h * 0.12f), strokeWidth = h * 0.16f, cap = StrokeCap.Round)
        drawLine(roadMajor, Offset(0f, h * 0.36f), Offset(w, h * 0.12f), strokeWidth = h * 0.11f, cap = StrokeCap.Round)
        // Ruta
        drawLine(route, Offset(w * 0.22f, h * 0.95f), Offset(w * 0.52f, h * 0.35f), strokeWidth = h * 0.065f, cap = StrokeCap.Round)

        // Etiqueta de ejemplo con halo
        val textSize = h * 0.16f
        val x = w * 0.42f
        val y = h * 0.88f
        val haloPaint = Paint().apply {
            isAntiAlias = true
            color = halo.toArgb()
            this.textSize = textSize
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            style = Paint.Style.STROKE
            strokeWidth = textSize * 0.28f
            strokeJoin = Paint.Join.ROUND
        }
        val textPaint = Paint().apply {
            isAntiAlias = true
            color = label.toArgb()
            this.textSize = textSize
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
        }
        drawContext.canvas.nativeCanvas.drawText(sampleLabel, x, y, haloPaint)
        drawContext.canvas.nativeCanvas.drawText(sampleLabel, x, y, textPaint)
    }
}

@Composable
fun SettingsMapColorProfilesScreen(vm: NortiaViewModel) {
    val profiles by vm.mapColorProfiles.collectAsState()
    val activeId by vm.activeMapColorProfileId.collectAsState()
    val mapStyle by vm.mapStyle.collectAsState()
    var deleteTarget by remember { mutableStateOf<MapColorProfile?>(null) }

    BackHandler { vm.go(AppScreen.Settings) }

    SettingsSubScreen(
        title = tr("Perfiles de color"),
        onBack = { vm.go(AppScreen.Settings) },
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                tr("Crea paletas de color sobre Nortia Design o Noche. Los perfiles se guardan en tu cuenta o en este dispositivo si navegas como invitado."),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Button(
                    onClick = { vm.go(AppScreen.SettingsMapProfileEditor(null)) },
                    enabled = profiles.size < MapColorProfiles.MAX_PROFILES,
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text(tr("Nuevo perfil"))
                }
                Text(
                    "${profiles.size}/${MapColorProfiles.MAX_PROFILES}",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            if (profiles.size >= MapColorProfiles.MAX_PROFILES) {
                Text(
                    tr("Alcanzaste el límite de perfiles guardados. Elimina uno para crear otro."),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.error,
                )
            }
            if (profiles.isEmpty()) {
                SettingsSectionCard {
                    Text(
                        tr("Aún no tienes perfiles de color."),
                        fontWeight = FontWeight.SemiBold,
                    )
                    Text(
                        tr("Toca “Nuevo perfil” para elegir un estilo base y personalizar sus colores."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 4.dp),
                    )
                }
            }
            profiles.forEach { profile ->
                val isActive = activeId == profile.id
                SettingsSectionCard {
                    MapPalettePreview(
                        profile = profile,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(84.dp),
                    )
                    Spacer(Modifier.height(8.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(
                                profile.name,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                tr(MapColorProfiles.baseLabelKey(profile.baseStyle)),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (isActive) {
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = MaterialTheme.colorScheme.primary,
                                contentColor = MaterialTheme.colorScheme.onPrimary,
                            ) {
                                Text(
                                    tr("Activo"),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Button(
                            onClick = { vm.setMapColorProfile(profile.id) },
                            enabled = !isActive,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp),
                        ) {
                            Text(tr(if (isActive) "Aplicado" else "Aplicar"))
                        }
                        OutlinedButton(
                            onClick = { vm.go(AppScreen.SettingsMapProfileEditor(profile.id)) },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp),
                        ) {
                            Text(tr("Editar"))
                        }
                    }
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        TextButton(onClick = { vm.duplicateMapColorProfile(profile.id) }) {
                            Text(tr("Duplicar"))
                        }
                        TextButton(
                            onClick = { deleteTarget = profile },
                            colors = androidx.compose.material3.ButtonDefaults.textButtonColors(
                                contentColor = MaterialTheme.colorScheme.error,
                            ),
                        ) {
                            Text(tr("Eliminar"))
                        }
                    }
                }
            }
            if (activeId == null && profiles.isNotEmpty()) {
                Text(
                    trf(
                        "Estilo integrado activo: {0}",
                        tr(if (mapStyle == "dark") "Noche" else if (mapStyle == "satellite") "Satélite" else "Nortia Design"),
                    ),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Spacer(Modifier.height(20.dp))
        }
    }

    deleteTarget?.let { target ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text(tr("¿Eliminar perfil?")) },
            text = { Text(trf("Se eliminará “{0}” de este dispositivo y de tu cuenta.", target.name)) },
            confirmButton = {
                TextButton(onClick = {
                    vm.deleteMapColorProfile(target.id)
                    deleteTarget = null
                }) {
                    Text(tr("Eliminar"), color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { deleteTarget = null }) { Text(tr("Cancelar")) }
            },
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SettingsMapColorProfileEditorScreen(vm: NortiaViewModel, profileId: String?) {
    val profiles by vm.mapColorProfiles.collectAsState()
    val existing = remember(profileId, profiles) {
        profileId?.let { id -> profiles.firstOrNull { it.id == id } }
    }
    var name by remember(profileId) { mutableStateOf(existing?.name.orEmpty()) }
    var baseStyle by remember(profileId) { mutableStateOf(existing?.baseStyle ?: MapColorProfiles.BASE_MERCEDES) }
    var tokens by remember(profileId) { mutableStateOf(existing?.tokens ?: emptyMap()) }
    var pickerToken by remember { mutableStateOf<MapColorToken?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val defaultProfileName = tr("Nuevo perfil")
    val emptyNameError = tr("Escribe un nombre para el perfil.")
    val saveLimitError = tr("No se pudo guardar el perfil. Revisa el límite de perfiles.")

    val draft = remember(name, baseStyle, tokens, existing, defaultProfileName) {
        MapColorProfile(
            id = existing?.id ?: "draft",
            name = name.trim().ifEmpty { defaultProfileName },
            baseStyle = baseStyle,
            tokens = tokens,
            createdAt = existing?.createdAt ?: Instant.now().toString(),
            updatedAt = Instant.now().toString(),
        )
    }

    fun save(applyAfter: Boolean = false) {
        val normalized = MapColorProfile(
            id = existing?.id ?: UUID.randomUUID().toString(),
            name = name.trim(),
            baseStyle = baseStyle,
            tokens = tokens,
            createdAt = existing?.createdAt ?: Instant.now().toString(),
            updatedAt = Instant.now().toString(),
        ).normalized()
        if (normalized.name.isEmpty()) {
            error = emptyNameError
            return
        }
        if (!vm.saveMapColorProfile(normalized)) {
            error = saveLimitError
            return
        }
        if (applyAfter) vm.setMapColorProfile(normalized.id)
        vm.go(AppScreen.SettingsMapProfiles)
    }

    BackHandler { vm.go(AppScreen.SettingsMapProfiles) }

    SettingsSubScreen(
        title = tr(if (existing == null) "Nuevo perfil" else "Editar perfil"),
        onBack = { vm.go(AppScreen.SettingsMapProfiles) },
        actions = {
            TextButton(onClick = { save(false) }) {
                Text(tr("Guardar"), fontWeight = FontWeight.SemiBold)
            }
        },
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            MapPalettePreview(
                profile = draft,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(150.dp),
            )
            error?.let {
                Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
            OutlinedTextField(
                value = name,
                onValueChange = {
                    name = it.take(60)
                    error = null
                },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
                label = { Text(tr("Nombre del perfil")) },
                shape = RoundedCornerShape(12.dp),
            )
            SettingsSectionCard(title = tr("Estilo base")) {
                Text(
                    tr("Los colores que no personalices usan este estilo. Puedes cambiar el estilo base sin perder tus colores propios."),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(8.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    MapColorProfiles.baseStyles.forEach { base ->
                        FilterChip(
                            selected = baseStyle == base,
                            onClick = { baseStyle = base },
                            label = { Text(tr(MapColorProfiles.baseLabelKey(base))) },
                        )
                    }
                }
            }

            MapColorProfiles.groups.forEach { group ->
                SettingsSectionCard(title = tr(group.title)) {
                    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        group.tokens.forEach { token ->
                            val override = tokens[token.id]
                            val effective = mapHexColor(draft.effectiveColor(token.id), Color.Gray)
                            val effectiveHex = if (token.id == MapColorProfiles.TOKEN_ROUTE && override == null) {
                                tr("Automático por modo")
                            } else {
                                draft.effectiveColor(token.id)
                            }
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(10.dp))
                                    .clickable { pickerToken = token }
                                    .padding(vertical = 7.dp, horizontal = 2.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(30.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(if (token.id == MapColorProfiles.TOKEN_ROUTE && override == null) Color(0xFF1D4ED8) else effective)
                                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(8.dp)),
                                )
                                Spacer(Modifier.width(10.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        tr(token.label),
                                        style = MaterialTheme.typography.bodyMedium,
                                        fontWeight = FontWeight.Medium,
                                    )
                                    Text(
                                        effectiveHex,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                if (override != null) {
                                    TextButton(onClick = { tokens = tokens - token.id }) {
                                        Text(tr("Restablecer"), style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                OutlinedButton(
                    onClick = { save(false) },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text(tr("Guardar"))
                }
                Button(
                    onClick = { save(true) },
                    modifier = Modifier.weight(1f),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    Text(tr("Guardar y aplicar"))
                }
            }
        }
    }

    pickerToken?.let { token ->
        MapColorPickerDialog(
            token = token,
            initialHex = draft.tokens[token.id]
                ?: if (token.id == MapColorProfiles.TOKEN_ROUTE) "#1D4ED8" else MapColorProfiles.defaultColor(baseStyle, token.id),
            onDismiss = { pickerToken = null },
            onConfirm = { hex ->
                tokens = tokens + (token.id to hex)
                pickerToken = null
            },
        )
    }
}

@Composable
private fun MapColorPickerDialog(
    token: MapColorToken,
    initialHex: String,
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit,
) {
    val normalizedInitial = MapColorProfiles.normalizeHex(initialHex) ?: "#000000"
    val initialHsv = remember(normalizedInitial) {
        FloatArray(3).also { AndroidColor.colorToHSV(AndroidColor.parseColor(normalizedInitial), it) }
    }
    var hue by remember(normalizedInitial) { mutableStateOf(initialHsv[0]) }
    var saturation by remember(normalizedInitial) { mutableStateOf(initialHsv[1]) }
    var value by remember(normalizedInitial) { mutableStateOf(initialHsv[2]) }
    var hexText by remember(normalizedInitial) { mutableStateOf(normalizedInitial) }
    val focusManager = LocalFocusManager.current

    fun applyHsv(h: Float, s: Float, v: Float) {
        hue = h
        saturation = s
        value = v
        hexText = hexForHsv(h, s, v)
    }

    val currentColor = mapHexColor(hexForHsv(hue, saturation, value), Color.Gray)
    val presets = listOf(
        "#0B1A2B", "#1D4ED8", "#2563EB", "#38BDF8",
        "#0F766E", "#2F9E6F", "#65A30D", "#F2C200",
        "#D97706", "#DC2626", "#DB2777", "#7C3AED",
        "#FFFFFF", "#E8E6DF", "#8FA3B8", "#000000",
    )

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(tr(token.label)) },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .background(currentColor)
                            .border(1.dp, MaterialTheme.colorScheme.outline, CircleShape),
                    )
                    Spacer(Modifier.width(10.dp))
                    OutlinedTextField(
                        value = hexText,
                        onValueChange = { raw ->
                            val cleaned = if (raw.startsWith("#")) raw else "#$raw"
                            hexText = cleaned.uppercase().take(7)
                            MapColorProfiles.normalizeHex(cleaned)?.let { valid ->
                                val hsv = FloatArray(3)
                                AndroidColor.colorToHSV(AndroidColor.parseColor(valid), hsv)
                                hue = hsv[0]
                                saturation = hsv[1]
                                value = hsv[2]
                            }
                        },
                        modifier = Modifier.weight(1f),
                        singleLine = true,
                        label = { Text("Hex") },
                        keyboardOptions = KeyboardOptions(
                            capitalization = KeyboardCapitalization.Characters,
                            imeAction = ImeAction.Done,
                        ),
                        keyboardActions = KeyboardActions(onDone = { focusManager.clearFocus() }),
                    )
                }
                Text(
                    "${tr("Tono")}: ${hue.roundToInt()}°",
                    style = MaterialTheme.typography.labelMedium,
                )
                Slider(
                    value = hue,
                    onValueChange = { applyHsv(it, saturation, value) },
                    valueRange = 0f..360f,
                )
                Text(
                    "${tr("Saturación")}: ${(saturation * 100).roundToInt()}%",
                    style = MaterialTheme.typography.labelMedium,
                )
                Slider(
                    value = saturation,
                    onValueChange = { applyHsv(hue, it, value) },
                    valueRange = 0f..1f,
                )
                Text(
                    "${tr("Brillo")}: ${(value * 100).roundToInt()}%",
                    style = MaterialTheme.typography.labelMedium,
                )
                Slider(
                    value = value,
                    onValueChange = { applyHsv(hue, saturation, it) },
                    valueRange = 0f..1f,
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    presets.forEach { preset ->
                        val color = mapHexColor(preset, Color.Gray)
                        Box(
                            modifier = Modifier
                                .size(28.dp)
                                .clip(CircleShape)
                                .background(color)
                                .border(
                                    if (color == currentColor) 2.dp else 1.dp,
                                    if (color == currentColor) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                    CircleShape,
                                )
                                .clickable {
                                    val hsv = FloatArray(3)
                                    AndroidColor.colorToHSV(AndroidColor.parseColor(preset), hsv)
                                    applyHsv(hsv[0], hsv[1], hsv[2])
                                },
                        )
                    }
                }
            }
        },
        confirmButton = {
            Button(onClick = {
                val finalHex = MapColorProfiles.normalizeHex(hexText) ?: hexForHsv(hue, saturation, value)
                onConfirm(finalHex)
            }) {
                Text(tr("Aceptar"))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text(tr("Cancelar")) }
        },
    )
}

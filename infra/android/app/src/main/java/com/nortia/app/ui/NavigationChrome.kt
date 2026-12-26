package com.nortia.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.TextButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.nortia.app.R
import com.nortia.app.data.JunctionSettings
import com.nortia.app.data.MapColorProfile
import com.nortia.app.data.NavigationManeuver
import com.nortia.app.data.NavigationProgress
import com.nortia.app.data.formatDistance
import com.nortia.app.data.formatDuration
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import java.text.SimpleDateFormat
import java.util.Date
import kotlin.math.roundToInt

@Composable
internal fun NavigationInstructionCapsule(
    next: NavigationManeuver?,
    prog: NavigationProgress?,
    destination: String,
    maxWidth: Dp,
    modifier: Modifier = Modifier,
) {
    val following = prog?.takeIf { !it.arrived }?.followingManeuver
    var expanded by remember(next?.id, prog?.arrived) { mutableStateOf(false) }
    val arrow = maneuverArrow(next?.type)
    val progressFraction = (prog?.progress ?: 0.0).toFloat().coerceIn(0f, 1f)
    val distanceLabel = when {
        prog == null -> tr("Buscando tu ubicación…")
        prog.arrived -> tr("Has llegado a tu destino")
        else -> next?.let { trf("En {0}", formatDistance(prog.distanceToNext)) } ?: tr("Sigue la ruta")
    }
    val instruction = next?.instruction?.takeIf { it.isNotBlank() }
        ?: tr(if (prog?.arrived == true) "Has llegado a tu destino" else "Sigue la ruta")
    val subtitle = when {
        prog?.arrived == true -> destination
        !next?.streetName.isNullOrBlank() -> next?.streetName.orEmpty()
        else -> destination
    }
    val collapsedText = if (distanceLabel == instruction) distanceLabel else "$distanceLabel · $instruction"

    Surface(
        onClick = { expanded = !expanded },
        modifier = modifier.widthIn(max = maxWidth),
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.93f),
        contentColor = MaterialTheme.colorScheme.onSurface,
        shadowElevation = 5.dp,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.75f)),
    ) {
        Row(
            modifier = Modifier.padding(start = 6.dp, end = 10.dp, top = 6.dp, bottom = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(Modifier.size(36.dp), contentAlignment = Alignment.Center) {
                if (prog != null) {
                    CircularProgressIndicator(
                        progress = { progressFraction },
                        modifier = Modifier.matchParentSize(),
                        color = MaterialTheme.colorScheme.primary,
                        trackColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.16f),
                        strokeWidth = 2.5.dp,
                        strokeCap = StrokeCap.Round,
                    )
                }
                Text(
                    arrow,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary,
                )
            }
            Spacer(Modifier.width(6.dp))
            Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
                if (expanded) {
                    Text(
                        distanceLabel,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        instruction,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 3,
                        overflow = TextOverflow.Ellipsis,
                    )
                    if (subtitle.isNotBlank()) {
                        Text(
                            subtitle,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                } else {
                    Text(
                        collapsedText,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                // La maniobra que llega justo después de la próxima.
                following?.let { then ->
                    val text = then.streetName?.takeIf { it.isNotBlank() } ?: then.instruction
                    Text(
                        "${tr("Luego")} ${maneuverArrow(then.type)} $text",
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.semantics {
                            contentDescription = "${Strings.tr("Luego")}: ${then.instruction}"
                        },
                    )
                }
            }
        }
    }
}

@Composable
internal fun NavigationOffRouteChip(
    recalculating: Boolean,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(50),
        color = MaterialTheme.colorScheme.error.copy(alpha = 0.94f),
        contentColor = MaterialTheme.colorScheme.onError,
        shadowElevation = 4.dp,
    ) {
        Text(
            tr(if (recalculating) "Fuera de ruta · recalculando…" else "Estás fuera de la ruta."),
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.SemiBold,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
        )
    }
}

@Composable
internal fun NavigationStatusCapsule(
    prog: NavigationProgress?,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(50),
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.93f),
        contentColor = MaterialTheme.colorScheme.onSurface,
        shadowElevation = 4.dp,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.75f)),
    ) {
        if (prog == null) {
            Text(
                tr("Calculando…"),
                style = MaterialTheme.typography.labelMedium,
                maxLines = 1,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            )
        } else {
            val eta = SimpleDateFormat("HH:mm", AppLocale.locale()).format(
                Date(System.currentTimeMillis() + (prog.remainingTimeSeconds * 1000).toLong()),
            )
            Row(
                modifier = Modifier.padding(horizontal = 11.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    formatDistance(prog.remainingDistance),
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                )
                Text(
                    " · ${formatDuration(prog.remainingTimeSeconds.toInt())} · $eta",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
    }
}

@Composable
internal fun NavigationMenuButton(
    hasBadge: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Box(modifier) {
        Surface(
            onClick = onClick,
            modifier = Modifier.size(44.dp),
            shape = CircleShape,
            color = MaterialTheme.colorScheme.surface.copy(alpha = 0.93f),
            contentColor = MaterialTheme.colorScheme.onSurface,
            shadowElevation = 5.dp,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.75f)),
        ) {
            Box(contentAlignment = Alignment.Center) {
                Icon(
                    Icons.Default.Menu,
                    contentDescription = tr("Abrir menú"),
                    modifier = Modifier.size(22.dp),
                )
            }
        }
        if (hasBadge) {
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .size(11.dp),
                contentAlignment = Alignment.Center,
            ) {
                Surface(
                    modifier = Modifier.size(11.dp),
                    shape = CircleShape,
                    color = MaterialTheme.colorScheme.primary,
                    contentColor = Color.White,
                    border = BorderStroke(1.5.dp, MaterialTheme.colorScheme.surface),
                ) {}
            }
        }
    }
}

@Composable
internal fun NavigationStopButton(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        modifier = modifier.size(44.dp),
        shape = CircleShape,
        color = MaterialTheme.colorScheme.error,
        contentColor = MaterialTheme.colorScheme.onError,
        shadowElevation = 6.dp,
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.35f)),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(
                Icons.Default.Close,
                contentDescription = tr("Terminar"),
                modifier = Modifier.size(20.dp),
            )
        }
    }
}

@Composable
internal fun NavigationExpandButton(
    expand: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        modifier = modifier.size(44.dp),
        shape = CircleShape,
        color = MaterialTheme.colorScheme.surface.copy(alpha = 0.93f),
        contentColor = MaterialTheme.colorScheme.onSurface,
        shadowElevation = 5.dp,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.75f)),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Icon(
                painter = painterResource(
                    if (expand) R.drawable.ic_fullscreen else R.drawable.ic_fullscreen_exit,
                ),
                contentDescription = tr(if (expand) "Ampliar vista" else "Minimizar vista"),
                modifier = Modifier.size(20.dp),
            )
        }
    }
}

@Composable
private fun DrawerHeader(
    title: String,
    subtitle: String,
    onClose: () -> Unit,
) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(
                title,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
            )
            if (subtitle.isNotBlank()) {
                Text(
                    subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        IconButton(onClick = onClose) {
            Icon(Icons.Default.Close, contentDescription = tr("Cerrar menú"))
        }
    }
}

@Composable
private fun DrawerVoiceCard(
    muted: Boolean,
    onMutedChange: (Boolean) -> Unit,
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                painter = painterResource(
                    if (muted) R.drawable.ic_volume_off else R.drawable.ic_volume_up,
                ),
                contentDescription = null,
                tint = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(20.dp),
            )
            Spacer(Modifier.width(8.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    tr("Voz"),
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.SemiBold,
                )
                Text(
                    tr(if (muted) "Voz silenciada" else "Voz activada"),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            Switch(
                checked = !muted,
                onCheckedChange = { onMutedChange(!it) },
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DrawerManeuverSettings(
    junction: JunctionSettings,
    onModeChange: (String) -> Unit,
    onTriggerChange: (String) -> Unit,
    onDistanceChange: (Int) -> Unit,
    onDurationChange: (String) -> Unit,
) {
    var distance by remember { mutableStateOf(junction.distanceM.toFloat()) }
    LaunchedEffect(junction.distanceM) { distance = junction.distanceM.toFloat() }

    Text(
        tr("Vista de maniobra"),
        style = MaterialTheme.typography.titleSmall,
        fontWeight = FontWeight.SemiBold,
    )
    Text(
        tr("Elige cómo mostrar la vista 2D de la próxima maniobra durante la navegación."),
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        listOf(
            "split" to tr("Dividida"),
            "fullscreen" to tr("Pantalla completa"),
            "off" to tr("Desactivada"),
        ).forEach { (value, label) ->
            FilterChip(
                selected = junction.mode == value,
                onClick = { onModeChange(value) },
                label = { Text(label, maxLines = 1) },
            )
        }
    }

    Text(
        tr("¿Cuándo mostrarla?"),
        style = MaterialTheme.typography.labelLarge,
        fontWeight = FontWeight.SemiBold,
    )
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        listOf(
            "all_maneuvers" to tr("Todas"),
            "complex_only" to tr("Solo complejas"),
            "manual" to tr("Manual"),
        ).forEach { (value, label) ->
            FilterChip(
                selected = junction.trigger == value,
                onClick = { onTriggerChange(value) },
                label = { Text(label, maxLines = 1) },
            )
        }
    }

    Text(
        trf("Distancia para mostrarla: {0} m", distance.roundToInt()),
        style = MaterialTheme.typography.labelLarge,
        fontWeight = FontWeight.SemiBold,
    )
    Slider(
        value = distance,
        onValueChange = { distance = it },
        onValueChangeFinished = { onDistanceChange(distance.roundToInt()) },
        valueRange = JunctionSettings.MIN_DISTANCE_M.toFloat()..JunctionSettings.MAX_DISTANCE_M.toFloat(),
        steps = 14,
        modifier = Modifier.fillMaxWidth(),
    )

    Text(
        tr("Duración en pantalla"),
        style = MaterialTheme.typography.labelLarge,
        fontWeight = FontWeight.SemiBold,
    )
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        listOf(
            "until_passed" to tr("Hasta pasarla"),
            "3s" to tr("3 s"),
            "5s" to tr("5 s"),
        ).forEach { (value, label) ->
            FilterChip(
                selected = junction.duration == value,
                onClick = { onDurationChange(value) },
                label = { Text(label, maxLines = 1) },
            )
        }
    }
}

@Composable
private fun DrawerLinkRow(
    label: String,
    trailing: String? = null,
    onClick: () -> Unit,
) {
    Surface(
        onClick = onClick,
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                label,
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.weight(1f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
            if (!trailing.isNullOrBlank()) {
                Text(
                    trailing,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary,
                    fontWeight = FontWeight.Bold,
                )
                Spacer(Modifier.width(6.dp))
            }
            Text(
                "›",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DrawerMapStyleSection(
    mapStyle: String,
    profiles: List<MapColorProfile>,
    activeProfileId: String?,
    onSelectBuiltin: (String) -> Unit,
    onSelectProfile: (String) -> Unit,
    onManageProfiles: (() -> Unit)? = null,
) {
    Text(
        tr("Estilo del mapa"),
        style = MaterialTheme.typography.titleSmall,
        fontWeight = FontWeight.SemiBold,
    )
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        listOf(
            "mercedes2013" to tr("Nortia Design"),
            "dark" to tr("Noche"),
            "satellite" to tr("Satélite"),
        ).forEach { (id, label) ->
            FilterChip(
                selected = activeProfileId == null && mapStyle == id,
                onClick = { onSelectBuiltin(id) },
                label = { Text(label, maxLines = 1) },
            )
        }
        profiles.forEach { profile ->
            FilterChip(
                selected = activeProfileId == profile.id,
                onClick = { onSelectProfile(profile.id) },
                label = { Text(profile.name, maxLines = 1) },
            )
        }
    }
    if (onManageProfiles != null) {
        TextButton(onClick = onManageProfiles) {
            Text(tr("Administrar perfiles"))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun NavigationDrawerContent(
    destination: String,
    muted: Boolean,
    onMutedChange: (Boolean) -> Unit,
    junction: JunctionSettings,
    onModeChange: (String) -> Unit,
    onTriggerChange: (String) -> Unit,
    onDistanceChange: (Int) -> Unit,
    onDurationChange: (String) -> Unit,
    mapStyle: String,
    colorProfiles: List<MapColorProfile>,
    activeColorProfileId: String?,
    onSelectMapStyle: (String) -> Unit,
    onSelectColorProfile: (String) -> Unit,
    manualAvailable: Boolean,
    onShowManual: () -> Unit,
    onFinish: () -> Unit,
    onClose: () -> Unit,
) {
    ModalDrawerSheet(modifier = Modifier.width(304.dp)) {
        Column(
            modifier = Modifier
                .fillMaxHeight()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            DrawerHeader(
                title = tr("Navegación"),
                subtitle = destination,
                onClose = onClose,
            )
            DrawerVoiceCard(muted = muted, onMutedChange = onMutedChange)
            HorizontalDivider()
            DrawerMapStyleSection(
                mapStyle = mapStyle,
                profiles = colorProfiles,
                activeProfileId = activeColorProfileId,
                onSelectBuiltin = onSelectMapStyle,
                onSelectProfile = onSelectColorProfile,
            )
            HorizontalDivider()
            DrawerManeuverSettings(
                junction = junction,
                onModeChange = onModeChange,
                onTriggerChange = onTriggerChange,
                onDistanceChange = onDistanceChange,
                onDurationChange = onDurationChange,
            )
            if (manualAvailable) {
                Surface(
                    onClick = onShowManual,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.primary,
                    contentColor = MaterialTheme.colorScheme.onPrimary,
                ) {
                    Box(
                        modifier = Modifier.padding(vertical = 10.dp),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            tr("Ver vista 2D"),
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                }
            }
            HorizontalDivider()
            Surface(
                onClick = onFinish,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.error,
                contentColor = MaterialTheme.colorScheme.onError,
            ) {
                Row(
                    modifier = Modifier.padding(vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center,
                ) {
                    Icon(Icons.Default.Close, contentDescription = null, modifier = Modifier.size(17.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(
                        tr("Terminar navegación"),
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold,
                    )
                }
            }
            Spacer(Modifier.height(4.dp))
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun MapDrawerContent(
    area: String,
    muted: Boolean,
    onMutedChange: (Boolean) -> Unit,
    junction: JunctionSettings,
    onModeChange: (String) -> Unit,
    onTriggerChange: (String) -> Unit,
    onDistanceChange: (Int) -> Unit,
    onDurationChange: (String) -> Unit,
    mapStyle: String,
    colorProfiles: List<MapColorProfile>,
    activeColorProfileId: String?,
    onSelectMapStyle: (String) -> Unit,
    onSelectColorProfile: (String) -> Unit,
    onManageProfiles: () -> Unit,
    unreadCount: Int,
    onOpenNotifications: () -> Unit,
    onOpenPlaces: () -> Unit,
    onOpenTracks: () -> Unit,
    onOpenOfflineMaps: () -> Unit,
    onOpenSettings: () -> Unit,
    accountName: String?,
    onSignIn: () -> Unit,
    onRegister: () -> Unit,
    onSignOut: () -> Unit,
    onClose: () -> Unit,
) {
    ModalDrawerSheet(modifier = Modifier.width(304.dp)) {
        Column(
            modifier = Modifier
                .fillMaxHeight()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            DrawerHeader(
                title = tr("Menú"),
                subtitle = area,
                onClose = onClose,
            )
            DrawerVoiceCard(muted = muted, onMutedChange = onMutedChange)
            DrawerMapStyleSection(
                mapStyle = mapStyle,
                profiles = colorProfiles,
                activeProfileId = activeColorProfileId,
                onSelectBuiltin = onSelectMapStyle,
                onSelectProfile = onSelectColorProfile,
                onManageProfiles = { onClose(); onManageProfiles() },
            )

            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surfaceContainerHigh,
            ) {
                Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                    if (accountName.isNullOrBlank()) {
                        Text(
                            tr("Invitado"),
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                            TextButton(onClick = onSignIn) { Text(tr("Entrar")) }
                            TextButton(onClick = onRegister) { Text(tr("Crear cuenta")) }
                        }
                    } else {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                accountName,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.weight(1f),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            TextButton(onClick = onSignOut) { Text(tr("Salir")) }
                        }
                    }
                }
            }

            HorizontalDivider()
            DrawerLinkRow(
                label = tr("Notificaciones"),
                trailing = if (unreadCount > 0) unreadCount.coerceAtMost(99).toString() else null,
                onClick = { onClose(); onOpenNotifications() },
            )
            DrawerLinkRow(
                label = tr("Lugares"),
                onClick = { onClose(); onOpenPlaces() },
            )
            DrawerLinkRow(
                label = tr("Recorridos"),
                onClick = { onClose(); onOpenTracks() },
            )
            DrawerLinkRow(
                label = tr("Mapas offline"),
                onClick = { onClose(); onOpenOfflineMaps() },
            )
            DrawerLinkRow(
                label = tr("Ajustes"),
                onClick = { onClose(); onOpenSettings() },
            )
            HorizontalDivider()
            DrawerManeuverSettings(
                junction = junction,
                onModeChange = onModeChange,
                onTriggerChange = onTriggerChange,
                onDistanceChange = onDistanceChange,
                onDurationChange = onDurationChange,
            )
            Spacer(Modifier.height(4.dp))
        }
    }
}

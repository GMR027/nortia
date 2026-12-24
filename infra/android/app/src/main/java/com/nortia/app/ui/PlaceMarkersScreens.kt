package com.nortia.app.ui

import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Refresh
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
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import coil.compose.AsyncImage
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.deletePlaceMarker
import com.nortia.app.go
import com.nortia.app.loadPersonalPlaceMarkers
import com.nortia.app.showMessage
import com.nortia.app.updatePlaceMarker
import com.nortia.app.data.PlaceMarkerImage
import com.nortia.app.data.PlaceMarkerImageException
import com.nortia.app.data.PoiCategory
import com.nortia.app.data.PoiIcons
import com.nortia.app.data.PoiMarkerColors
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Avatar circular de un marcador (global o personal): imagen personalizada si
 * está disponible; si no, el icono integrado de la categoría.
 */
@Composable
fun PlaceMarkerAvatar(
    category: PoiCategory,
    imageModel: Any?,
    size: Int,
    modifier: Modifier = Modifier,
) {
    val shape = CircleShape
    if (imageModel != null) {
        AsyncImage(
            model = imageModel,
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = modifier
                .size(size.dp)
                .clip(shape)
                .border(1.dp, MaterialTheme.colorScheme.primary, shape)
                .background(MaterialTheme.colorScheme.surfaceVariant, shape),
        )
    } else {
        MarkerIconGlyph(
            icon = category.icon,
            size = size,
            modifier = modifier
                .clip(shape)
                .border(1.dp, MaterialTheme.colorScheme.primary, shape),
        )
    }
}

@Composable
fun MarkerIconGlyph(
    icon: String,
    size: Int,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val bitmap = remember(icon) {
        PoiIcons.loadMarkerBitmap(context, PoiIcons.normalize(icon), PoiMarkerColors())
    }
    if (bitmap != null) {
        Image(
            bitmap = bitmap.asImageBitmap(),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = modifier.size(size.dp),
        )
    } else {
        Box(
            modifier = modifier
                .size(size.dp)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.surfaceVariant),
            contentAlignment = Alignment.Center,
        ) {
            Icon(
                Icons.Default.Place,
                contentDescription = null,
                modifier = Modifier.size((size * 0.6f).dp),
            )
        }
    }
}

@Composable
private fun markerIconLabel(icon: String): String = when (PoiIcons.normalize(icon)) {
    "fuel" -> tr("Gasolinera")
    "hospital" -> tr("Hospital")
    "landmark" -> tr("Monumento")
    "pill" -> tr("Farmacia")
    "utensils" -> tr("Restaurante")
    "bed" -> tr("Hotel")
    "shopping-cart" -> tr("Supermercado")
    "banknote" -> tr("Banco")
    "trees" -> tr("Parque")
    "binoculars" -> tr("Mirador")
    "square-parking" -> tr("Estacionamiento")
    "zap" -> tr("Recarga")
    else -> tr("Ubicación")
}

private fun readMarkerBytes(context: Context, uri: Uri, maxBytes: Int): ByteArray? {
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
fun PlaceMarkersScreen(args: AppScreen.PlaceMarkers, vm: NortiaViewModel) {
    val markers by vm.personalPlaceMarkers.collectAsState()
    val loading by vm.personalPlaceMarkersLoading.collectAsState()
    val error by vm.personalPlaceMarkersError.collectAsState()
    val places by vm.savedPlaces.collectAsState()
    val imageModels by vm.placeMarkerImageModels.collectAsState()
    val session by vm.session.collectAsState()
    val backTarget = if (args.fromSettings) AppScreen.Settings else AppScreen.Places
    var editing by remember { mutableStateOf<Pair<Boolean, PoiCategory?>>(false to null) }
    var deleteTarget by remember { mutableStateOf<PoiCategory?>(null) }

    BackHandler { vm.go(backTarget) }
    LaunchedEffect(Unit) {
        if (session != null) vm.loadPersonalPlaceMarkers()
    }

    val usageByMarker = remember(places) {
        places.mapNotNull { it.categoryId }.groupingBy { it }.eachCount()
    }

    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding(),
        ) {
            ScreenTopBar(
                title = tr("Mis marcadores"),
                onBack = { vm.go(backTarget) },
                actions = {
                    IconButton(onClick = { vm.loadPersonalPlaceMarkers() }) {
                        Icon(Icons.Default.Refresh, contentDescription = tr("Actualizar"))
                    }
                    IconButton(
                        onClick = { editing = true to null },
                        enabled = markers.size < PlaceMarkerImage.MAX_MARKERS,
                    ) {
                        Icon(Icons.Default.Add, contentDescription = tr("Nuevo marcador"))
                    }
                },
            )
            if (session == null) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(24.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(tr("Inicia sesión para ver tus marcadores."))
                    Spacer(Modifier.height(12.dp))
                    Button(onClick = { vm.go(AppScreen.Login) }) { Text(tr("Entrar")) }
                }
                return@Column
            }
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 14.dp),
            ) {
                Text(
                    tr("Crea marcadores propios con un icono o una imagen y úsalos en tus lugares."),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(top = 4.dp, bottom = 10.dp),
                )
                error?.let {
                    Text(
                        it,
                        color = MaterialTheme.colorScheme.error,
                        modifier = Modifier.padding(bottom = 8.dp),
                    )
                }
                if (loading && markers.isEmpty()) {
                    Box(
                        Modifier.fillMaxWidth().padding(vertical = 30.dp),
                        contentAlignment = Alignment.Center,
                    ) { CircularProgressIndicator() }
                } else if (!loading && markers.isEmpty()) {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            horizontalAlignment = Alignment.CenterHorizontally,
                        ) {
                            MarkerIconGlyph(icon = "map-pin", size = 56)
                            Spacer(Modifier.height(10.dp))
                            Text(
                                tr("Todavía no tienes marcadores"),
                                fontWeight = FontWeight.SemiBold,
                                style = MaterialTheme.typography.titleMedium,
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                tr("Crea marcadores como Casa, Trabajo o Mirador con su propio icono o imagen."),
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            Spacer(Modifier.height(12.dp))
                            Button(
                                onClick = { editing = true to null },
                                shape = RoundedCornerShape(12.dp),
                            ) {
                                Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(tr("Crear mi primer marcador"))
                            }
                        }
                    }
                } else {
                    markers.forEach { marker ->
                        val usage = usageByMarker[marker.id] ?: 0
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 5.dp),
                            shape = RoundedCornerShape(14.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                val model = marker.imagePath?.let { imageModels[it] }
                                PlaceMarkerAvatar(marker, model, 52)
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        marker.nameEs,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    Text(
                                        when {
                                            usage == 0 -> tr("Aún no se usa")
                                            usage == 1 -> tr("Se usa en 1 lugar")
                                            else -> trf("Se usa en {0} lugares", usage)
                                        },
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                IconButton(onClick = { editing = true to marker }) {
                                    Icon(Icons.Default.Edit, contentDescription = tr("Editar marcador"))
                                }
                                IconButton(onClick = { deleteTarget = marker }) {
                                    Icon(Icons.Default.Delete, contentDescription = tr("Eliminar marcador"))
                                }
                            }
                        }
                    }
                }
                if (markers.size >= PlaceMarkerImage.MAX_MARKERS) {
                    Text(
                        tr("Puedes crear hasta 50 marcadores personales."),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }
                Spacer(Modifier.height(20.dp))
            }
        }
    }

    val editor = editing
    if (editor.first) {
        PlaceMarkerEditorDialog(
            vm = vm,
            marker = editor.second,
            personalCount = markers.size,
            onClose = { editing = false to null },
            onSaved = { editing = false to null },
        )
    }

    deleteTarget?.let { marker ->
        val usage = usageByMarker[marker.id] ?: 0
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text(tr("¿Eliminar este marcador?")) },
            text = {
                Text(
                    when (usage) {
                        0 -> tr("Se eliminará de tu cuenta. Esta acción no se puede deshacer.")
                        1 -> tr("Se usa en 1 lugar. Ese lugar quedará sin marcador y volverá al icono genérico.")
                        else -> trf("Se usa en {0} lugares. Esos lugares quedarán sin marcador y volverán al icono genérico.", usage)
                    },
                )
            },
            confirmButton = {
                TextButton(onClick = {
                    deleteTarget = null
                    vm.deletePlaceMarker(marker) { errorMessage ->
                        if (errorMessage != null) vm.showMessage(errorMessage)
                    }
                }) { Text(tr("Sí, eliminar")) }
            },
            dismissButton = {
                TextButton(onClick = { deleteTarget = null }) { Text(tr("Cancelar")) }
            },
        )
    }
}

@Composable
fun PlaceMarkerEditorDialog(
    vm: NortiaViewModel,
    marker: PoiCategory?,
    personalCount: Int,
    onClose: () -> Unit,
    onSaved: (PoiCategory?) -> Unit,
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val busy by vm.placeMarkerBusy.collectAsState()
    val imageModels by vm.placeMarkerImageModels.collectAsState()
    var name by remember(marker?.id) { mutableStateOf(marker?.nameEs.orEmpty()) }
    var icon by remember(marker?.id) { mutableStateOf(PoiIcons.normalize(marker?.icon)) }
    var preparedBytes by remember(marker?.id) { mutableStateOf<ByteArray?>(null) }
    var removeImage by remember(marker?.id) { mutableStateOf(false) }
    var preparing by remember { mutableStateOf(false) }
    var submitting by remember { mutableStateOf(false) }
    var error by remember(marker?.id) { mutableStateOf<String?>(null) }

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) {
            scope.launch {
                error = null
                preparing = true
                try {
                    val raw = withContext(Dispatchers.IO) {
                        readMarkerBytes(context, uri, PlaceMarkerImage.MAX_BYTES + 1)
                    }
                    if (raw == null) {
                        error = Strings.tr("No pudimos leer la imagen. Prueba con otro archivo.")
                    } else if (raw.size > PlaceMarkerImage.MAX_BYTES) {
                        error = Strings.tr("El archivo supera los 2 MB. Prueba con uno más pequeño.")
                    } else {
                        try {
                            preparedBytes = withContext(Dispatchers.IO) { PlaceMarkerImage.prepare(raw) }
                            removeImage = false
                        } catch (e: PlaceMarkerImageException) {
                            error = e.message ?: Strings.tr("No pudimos preparar la imagen. Inténtalo de nuevo.")
                        }
                    }
                } finally {
                    preparing = false
                }
            }
        }
    }

    val previewBitmap = remember(preparedBytes) {
        preparedBytes?.let { bytes ->
            try {
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            } catch (_: Exception) {
                null
            }
        }
    }
    val savedModel = if (!removeImage) marker?.imagePath?.let { imageModels[it] } else null
    val disabled = busy || submitting || preparing

    Dialog(onDismissRequest = { if (!disabled) onClose() }) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        ) {
            Column(
                modifier = Modifier
                    .verticalScroll(rememberScrollState())
                    .padding(18.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        tr(if (marker == null) "Nuevo marcador" else "Editar marcador"),
                        style = MaterialTheme.typography.titleLarge,
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(onClick = onClose, enabled = !disabled) {
                        Icon(Icons.Default.Close, contentDescription = tr("Cerrar"))
                    }
                }
                Spacer(Modifier.height(8.dp))
                error?.let {
                    Text(
                        it,
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodyMedium,
                        modifier = Modifier.padding(bottom = 8.dp),
                    )
                }
                OutlinedTextField(
                    value = name,
                    onValueChange = {
                        if (it.length <= PlaceMarkerImage.MAX_NAME_LENGTH) name = it
                        error = null
                    },
                    label = { Text(tr("Nombre del marcador")) },
                    placeholder = { Text(tr("Ej. Casa, Trabajo, Mirador favorito")) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                )
                Spacer(Modifier.height(12.dp))
                Text(tr("Icono"), style = MaterialTheme.typography.labelLarge)
                Spacer(Modifier.height(6.dp))
                PoiIcons.iconNames.chunked(5).forEach { rowIcons ->
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        rowIcons.forEach { iconKey ->
                            val selected = icon == iconKey
                            Surface(
                                modifier = Modifier
                                    .weight(1f)
                                    .clickable(enabled = !disabled) { icon = iconKey; error = null },
                                shape = RoundedCornerShape(12.dp),
                                color = if (selected) MaterialTheme.colorScheme.primary.copy(alpha = 0.14f)
                                else MaterialTheme.colorScheme.surfaceContainerHigh,
                                border = BorderStroke(
                                    1.dp,
                                    if (selected) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                ),
                            ) {
                                Box(
                                    modifier = Modifier.padding(vertical = 6.dp),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    MarkerIconGlyph(icon = iconKey, size = 32)
                                }
                            }
                        }
                        repeat(5 - rowIcons.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
                Spacer(Modifier.height(6.dp))
                Text(
                    markerIconLabel(icon),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(14.dp))
                Text(tr("Imagen (opcional)"), style = MaterialTheme.typography.labelLarge)
                Spacer(Modifier.height(6.dp))
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(MaterialTheme.colorScheme.surfaceContainerHigh)
                        .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(14.dp))
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .size(72.dp)
                            .clip(CircleShape)
                            .border(2.dp, MaterialTheme.colorScheme.primary, CircleShape)
                            .background(MaterialTheme.colorScheme.surfaceVariant, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        when {
                            previewBitmap != null -> Image(
                                bitmap = previewBitmap.asImageBitmap(),
                                contentDescription = tr("Vista previa del marcador"),
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize().clip(CircleShape),
                            )
                            savedModel != null -> AsyncImage(
                                model = savedModel,
                                contentDescription = tr("Vista previa del marcador"),
                                contentScale = ContentScale.Crop,
                                modifier = Modifier.fillMaxSize().clip(CircleShape),
                            )
                            else -> MarkerIconGlyph(icon = icon, size = 44)
                        }
                    }
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(
                            tr("Si añades una imagen, sustituye al icono en el mapa y en tus lugares."),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            tr("PNG o WebP de 64 a 1024 px, máximo 2 MB."),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 2.dp),
                        )
                        Spacer(Modifier.height(8.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            OutlinedButton(
                                onClick = {
                                    picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                                },
                                enabled = !disabled,
                                shape = RoundedCornerShape(10.dp),
                            ) {
                                if (preparing) {
                                    CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp)
                                    Spacer(Modifier.width(6.dp))
                                    Text(tr("Preparando imagen…"))
                                } else {
                                    Text(
                                        tr(
                                            when {
                                                preparedBytes != null || savedModel != null -> "Cambiar imagen"
                                                else -> "Subir imagen"
                                            },
                                        ),
                                    )
                                }
                            }
                        }
                        if (preparedBytes != null || savedModel != null) {
                            TextButton(
                                onClick = {
                                    preparedBytes = null
                                    removeImage = true
                                    error = null
                                },
                                enabled = !disabled,
                            ) { Text(tr("Quitar imagen")) }
                        }
                    }
                }
                Spacer(Modifier.height(16.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = onClose,
                        enabled = !disabled,
                        modifier = Modifier.weight(1f).height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) { Text(tr("Cancelar")) }
                    Button(
                        onClick = {
                            val clean = name.trim()
                            error = when {
                                clean.isEmpty() -> Strings.tr("Escribe un nombre para el marcador.")
                                clean.length > PlaceMarkerImage.MAX_NAME_LENGTH -> Strings.tr("El nombre del marcador es demasiado largo.")
                                marker == null && personalCount >= PlaceMarkerImage.MAX_MARKERS ->
                                    Strings.tr("Puedes crear hasta 50 marcadores personales.")
                                else -> null
                            }
                            if (error != null) return@Button
                            submitting = true
                            val finish: (String?, PoiCategory?) -> Unit = { message, saved ->
                                submitting = false
                                if (message != null) {
                                    error = message
                                } else {
                                    onSaved(saved)
                                    onClose()
                                }
                            }
                            if (marker == null) {
                                vm.createPlaceMarker(clean, icon, preparedBytes, finish)
                            } else {
                                vm.updatePlaceMarker(
                                    marker = marker,
                                    name = clean,
                                    icon = icon,
                                    imageBytes = preparedBytes,
                                    removeImage = removeImage && preparedBytes == null,
                                    onDone = finish,
                                )
                            }
                        },
                        enabled = !disabled,
                        modifier = Modifier.weight(1f).height(48.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        if (busy || submitting) {
                            CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp)
                            Spacer(Modifier.width(8.dp))
                            Text(tr("Guardando…"))
                        } else {
                            Text(tr("Guardar marcador"))
                        }
                    }
                }
                Spacer(Modifier.height(4.dp))
            }
        }
    }
}

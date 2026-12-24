package com.nortia.app.ui

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.nortia.app.AppScreen
import com.nortia.app.NortiaViewModel
import com.nortia.app.deletePlace
import com.nortia.app.go
import com.nortia.app.loadPhotoUrls
import com.nortia.app.loadSavedPlaces
import com.nortia.app.resolveAddress
import com.nortia.app.savePlace
import com.nortia.app.showMessage
import com.nortia.app.toggleFavorite
import com.nortia.app.uploadPhoto
import com.nortia.app.data.AppConfig
import com.nortia.app.data.PhotoCompressor
import com.nortia.app.data.SavedPlace
import kotlinx.coroutines.launch

@Composable
fun ScreenTopBar(
    title: String,
    onBack: (() -> Unit)? = null,
    actions: @Composable () -> Unit = {},
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .statusBarsPadding()
            .padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (onBack != null) {
            IconButton(onClick = onBack) {
                Icon(Icons.Default.ArrowBack, contentDescription = tr("Volver"))
            }
        } else {
            Spacer(Modifier.width(8.dp))
        }
        Text(
            title,
            style = MaterialTheme.typography.titleLarge,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f),
        )
        actions()
    }
}

@Composable
fun PlacesScreen(vm: NortiaViewModel) {
    val places by vm.savedPlaces.collectAsState()
    val loading by vm.savedPlacesLoading.collectAsState()
    val error by vm.savedPlacesError.collectAsState()
    val photoUrls by vm.photoUrls.collectAsState()
    val session by vm.session.collectAsState()
    val categories by vm.categories.collectAsState()
    val personalMarkers by vm.personalPlaceMarkers.collectAsState()
    val imageModels by vm.placeMarkerImageModels.collectAsState()
    val allCategories = categories + personalMarkers
    var deleteTarget by remember { mutableStateOf<SavedPlace?>(null) }
    BackHandler { vm.go(AppScreen.Map) }

    LaunchedEffect(places) {
        vm.loadPhotoUrls(places.flatMap { it.photoPaths.take(1) })
    }

    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding(),
        ) {
            ScreenTopBar(
                title = tr("Mis lugares"),
                onBack = { vm.go(AppScreen.Map) },
                actions = {
                    TextButton(onClick = { vm.go(AppScreen.PlaceMarkers()) }) {
                        Text(tr("Marcadores"))
                    }
                    IconButton(onClick = { vm.loadSavedPlaces() }) {
                        Icon(Icons.Default.Refresh, contentDescription = tr("Actualizar"))
                    }
                    IconButton(
                        onClick = {
                            if (session == null) {
                                vm.go(AppScreen.Login)
                            } else {
                                val loc = vm.userLocation.value
                                vm.go(
                                    AppScreen.PlaceForm(
                                        latitude = loc?.lat ?: AppConfig.INITIAL_LAT,
                                        longitude = loc?.lng ?: AppConfig.INITIAL_LNG,
                                        fromPlaces = true,
                                    ),
                                )
                            }
                        },
                    ) {
                        Icon(Icons.Default.Add, contentDescription = tr("Nuevo lugar"))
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
                    Text(tr("Inicia sesión para ver tus lugares guardados."))
                    Spacer(Modifier.height(12.dp))
                    Button(onClick = { vm.go(AppScreen.Login) }) { Text(tr("Entrar")) }
                }
                return@Column
            }
            if (loading && places.isEmpty()) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
            } else {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 14.dp),
                ) {
                    error?.let {
                        Text(
                            it,
                            color = MaterialTheme.colorScheme.error,
                            modifier = Modifier.padding(vertical = 10.dp),
                        )
                    }
                    if (!loading && places.isEmpty() && error == null) {
                        Text(tr("Aún no tienes lugares guardados. Toca el mapa o busca un lugar para guardarlo."),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(vertical = 20.dp),
                        )
                    }
                    places.forEach { place ->
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 5.dp)
                                .clickable {
                                    vm.loadPhotoUrls(place.photoPaths)
                                    vm.go(AppScreen.PlaceDetail(place.id))
                                },
                            shape = RoundedCornerShape(14.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        ) {
                            Row(
                                modifier = Modifier.padding(12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                val thumb = place.photoPaths.firstOrNull()?.let { photoUrls[it] }
                                Box(
                                    modifier = Modifier
                                        .size(64.dp)
                                        .clip(RoundedCornerShape(10.dp)),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    if (thumb != null) {
                                        AsyncImage(
                                            model = thumb,
                                            contentDescription = place.name,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.fillMaxSize(),
                                        )
                                    } else {
                                        Surface(
                                            modifier = Modifier.fillMaxSize(),
                                            color = MaterialTheme.colorScheme.surfaceVariant,
                                        ) {
                                            Box(contentAlignment = Alignment.Center) {
                                                Icon(Icons.Default.Place, contentDescription = null)
                                            }
                                        }
                                    }
                                }
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(
                                        place.name,
                                        fontWeight = FontWeight.SemiBold,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                    val category = allCategories.firstOrNull {
                                        it.id == place.categoryId || it.slug == place.categorySlug
                                    }
                                    val localizedCategory = category?.displayName(LocalAppLanguage.current == "en")
                                        ?: if (LocalAppLanguage.current == "en") {
                                            place.categoryNameEn ?: place.categoryName
                                        } else {
                                            place.categoryName
                                        }
                                    if (!localizedCategory.isNullOrBlank()) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            if (category != null) {
                                                PlaceMarkerAvatar(
                                                    category = category,
                                                    imageModel = category.imagePath?.let { imageModels[it] },
                                                    size = 18,
                                                )
                                                Spacer(Modifier.width(4.dp))
                                            }
                                            Text(
                                                localizedCategory,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.primary,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis,
                                            )
                                        }
                                    }
                                    place.address?.takeIf { it.isNotBlank() }?.let {
                                        Text(
                                            it,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                    if (place.photoPaths.isNotEmpty()) {
                                        Text(
                                            trf("{0} foto(s)", place.photoPaths.size),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.primary,
                                        )
                                    }
                                }
                                IconButton(onClick = { vm.toggleFavorite(place) }) {
                                    Icon(
                                        if (place.isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                                        contentDescription = tr(if (place.isFavorite) "Quitar favorito" else "Marcar favorito"),
                                        tint = if (place.isFavorite) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
                                    )
                                }
                                IconButton(onClick = { deleteTarget = place }) {
                                    Icon(Icons.Default.Delete, contentDescription = tr("Eliminar lugar"))
                                }
                            }
                        }
                    }
                    Spacer(Modifier.height(20.dp))
                }
            }
        }
    }

    deleteTarget?.let { place ->
        AlertDialog(
            onDismissRequest = { deleteTarget = null },
            title = { Text(tr("¿Eliminar lugar?")) },
            text = { Text(trf("Se eliminará “{0}” y sus fotos de tu cuenta.", place.name)) },
            confirmButton = {
                TextButton(onClick = {
                    vm.deletePlace(place.id)
                    deleteTarget = null
                }) { Text(tr("Eliminar")) }
            },
            dismissButton = {
                TextButton(onClick = { deleteTarget = null }) { Text(tr("Cancelar")) }
            },
        )
    }
}

@Composable
fun PlaceDetailScreen(placeId: String, vm: NortiaViewModel) {
    val places by vm.savedPlaces.collectAsState()
    val photoUrls by vm.photoUrls.collectAsState()
    val uploading by vm.photoUploading.collectAsState()
    val categories by vm.categories.collectAsState()
    val personalMarkers by vm.personalPlaceMarkers.collectAsState()
    val imageModels by vm.placeMarkerImageModels.collectAsState()
    val allCategories = categories + personalMarkers
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val place = places.firstOrNull { it.id == placeId }
    var deleteConfirm by remember { mutableStateOf(false) }
    BackHandler { vm.go(AppScreen.Places) }

    LaunchedEffect(place?.id, place?.photoPaths) {
        place?.let { vm.loadPhotoUrls(it.photoPaths) }
    }

    val picker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri: Uri? ->
        if (uri != null) {
            scope.launch {
                val bytes = PhotoCompressor.compressJpeg(context, uri)
                if (bytes != null) vm.uploadPhoto(placeId, bytes) else vm.showMessage(com.nortia.app.i18n.Strings.tr("No pudimos preparar la foto."))
            }
        }
    }

    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding(),
        ) {
            ScreenTopBar(
                title = place?.name ?: tr("Lugar"),
                onBack = { vm.go(AppScreen.Places) },
                actions = {
                    if (place != null) {
                        IconButton(onClick = { vm.toggleFavorite(place) }) {
                            Icon(
                                if (place.isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                                contentDescription = tr("Favorito"),
                            )
                        }
                        IconButton(onClick = { deleteConfirm = true }) {
                            Icon(Icons.Default.Delete, contentDescription = tr("Eliminar lugar"))
                        }
                    }
                },
            )
            if (place == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
                return@Column
            }
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
            ) {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                ) {
                    Column(Modifier.padding(14.dp)) {
                        val category = allCategories.firstOrNull {
                            it.id == place.categoryId || it.slug == place.categorySlug
                        }
                        val localizedCategory = category?.displayName(LocalAppLanguage.current == "en")
                            ?: if (LocalAppLanguage.current == "en") {
                                place.categoryNameEn ?: place.categoryName
                            } else {
                                place.categoryName
                            }
                        if (!localizedCategory.isNullOrBlank()) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                if (category != null) {
                                    PlaceMarkerAvatar(
                                        category = category,
                                        imageModel = category.imagePath?.let { imageModels[it] },
                                        size = 24,
                                    )
                                    Spacer(Modifier.width(8.dp))
                                }
                                Text(
                                    localizedCategory,
                                    color = MaterialTheme.colorScheme.primary,
                                    style = MaterialTheme.typography.labelLarge,
                                )
                            }
                        }
                        place.address?.takeIf { it.isNotBlank() }?.let {
                            Text(it, modifier = Modifier.padding(top = 4.dp))
                        }
                        place.description?.takeIf { it.isNotBlank() }?.let {
                            Text(
                                it,
                                modifier = Modifier.padding(top = 8.dp),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        Text(
                            trf("Coordenadas: {0}, {1}", "%.5f".format(place.latitude), "%.5f".format(place.longitude)),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(top = 8.dp),
                        )
                    }
                }
                Spacer(Modifier.height(14.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        trf("Fotos ({0})", place.photoPaths.size),
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.weight(1f),
                    )
                    Button(
                        onClick = {
                            picker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                        },
                        enabled = !uploading,
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        if (uploading) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(tr("Añadir foto"))
                        }
                    }
                }
                Spacer(Modifier.height(8.dp))
                if (place.photoPaths.isEmpty()) {
                    Text(tr("Este lugar aún no tiene fotos."),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                place.photoPaths.forEach { path ->
                    val url = photoUrls[path]
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 5.dp),
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surfaceVariant,
                    ) {
                        if (url != null) {
                            AsyncImage(
                                model = url,
                                contentDescription = trf("Foto de {0}", place.name),
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(220.dp)
                                    .clip(RoundedCornerShape(14.dp)),
                            )
                        } else {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(140.dp),
                                contentAlignment = Alignment.Center,
                            ) {
                                CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.dp)
                            }
                        }
                    }
                }
                Spacer(Modifier.height(24.dp))
            }
        }
    }

    if (deleteConfirm) {
        AlertDialog(
            onDismissRequest = { deleteConfirm = false },
            title = { Text(tr("¿Eliminar lugar?")) },
            text = { Text(trf("Se eliminará “{0}” de tu cuenta y de este dispositivo.", place?.name.orEmpty())) },
            confirmButton = {
                TextButton(onClick = {
                    deleteConfirm = false
                    vm.deletePlace(placeId)
                }) { Text(tr("Eliminar")) }
            },
            dismissButton = {
                TextButton(onClick = { deleteConfirm = false }) { Text(tr("Cancelar")) }
            },
        )
    }
}

@Composable
fun PlaceFormScreen(args: AppScreen.PlaceForm, vm: NortiaViewModel) {
    val places by vm.savedPlaces.collectAsState()
    val categories by vm.categories.collectAsState()
    val personalMarkers by vm.personalPlaceMarkers.collectAsState()
    val imageModels by vm.placeMarkerImageModels.collectAsState()
    val loading by vm.savedPlacesLoading.collectAsState()
    val place = args.placeId?.let { id -> places.firstOrNull { it.id == id } }

    LaunchedEffect(args.placeId) {
        if (args.placeId != null && place == null) vm.loadSavedPlaces()
    }

    if (args.placeId != null && place == null) {
        Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
            Column {
                ScreenTopBar(title = tr("Editar lugar"), onBack = { vm.go(if (args.fromPlaces) AppScreen.Places else AppScreen.Map) })
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            }
        }
        return
    }

    PlaceFormContent(args, place, categories, personalMarkers, imageModels, loading, vm)
}

@Composable
private fun PlaceFormContent(
    args: AppScreen.PlaceForm,
    place: SavedPlace?,
    categories: List<com.nortia.app.data.PoiCategory>,
    personalMarkers: List<com.nortia.app.data.PoiCategory>,
    imageModels: Map<String, Any>,
    loading: Boolean,
    vm: NortiaViewModel,
) {
    val allCategories = categories + personalMarkers
    val initialCategorySlug = remember(place?.id, args.initialCategorySlug, categories, personalMarkers) {
        args.initialCategorySlug
            ?: place?.categoryId?.let { id -> allCategories.firstOrNull { it.id == id }?.slug }
            ?: place?.categorySlug
            ?: "gas_station"
    }
    var name by remember(place?.id) { mutableStateOf(place?.name ?: args.initialName.orEmpty()) }
    var description by remember(place?.id) { mutableStateOf(place?.description.orEmpty()) }
    var address by remember(place?.id) { mutableStateOf(place?.address ?: args.initialAddress.orEmpty()) }
    var selectedSlug by remember(place?.id, initialCategorySlug) { mutableStateOf(initialCategorySlug) }
    var favorite by remember(place?.id) { mutableStateOf(place?.isFavorite ?: false) }
    var categoryMenu by remember { mutableStateOf(false) }
    var showMarkerDialog by remember { mutableStateOf(false) }
    var localError by remember { mutableStateOf<String?>(null) }
    val latitude = place?.latitude ?: args.latitude ?: AppConfig.INITIAL_LAT
    val longitude = place?.longitude ?: args.longitude ?: AppConfig.INITIAL_LNG

    LaunchedEffect(Unit) {
        if (address.isBlank()) {
            vm.resolveAddress(latitude, longitude) { resolved ->
                if (address.isBlank() && resolved != null) address = resolved
            }
        }
    }

    BackHandler { vm.go(if (args.fromPlaces) AppScreen.Places else AppScreen.Map) }
    Surface(modifier = Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding(),
        ) {
            ScreenTopBar(
                title = tr(if (place == null) "Nuevo lugar" else "Editar lugar"),
                onBack = { vm.go(if (args.fromPlaces) AppScreen.Places else AppScreen.Map) },
            )
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp),
            ) {
                Text(
                    trf("Coordenadas: {0}, {1}", "%.5f".format(latitude), "%.5f".format(longitude)),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(bottom = 10.dp),
                )
                localError?.let {
                    Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(bottom = 8.dp))
                }
                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it; localError = null },
                    label = { Text(tr("Título")) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                )
                Spacer(Modifier.height(10.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        tr("Categoría"),
                        style = MaterialTheme.typography.labelLarge,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = { showMarkerDialog = true }) {
                        Text(tr("Nuevo marcador"))
                    }
                }
                val selectedCategory = allCategories.firstOrNull { it.slug == selectedSlug }
                Box {
                    OutlinedButton(
                        onClick = { categoryMenu = true },
                        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                        shape = RoundedCornerShape(12.dp),
                    ) {
                        if (selectedCategory != null) {
                            PlaceMarkerAvatar(
                                category = selectedCategory,
                                imageModel = selectedCategory.imagePath?.let { imageModels[it] },
                                size = 22,
                            )
                            Spacer(Modifier.width(8.dp))
                        }
                        Text(selectedCategory?.displayName(LocalAppLanguage.current == "en") ?: selectedSlug)
                    }
                    DropdownMenu(
                        expanded = categoryMenu,
                        onDismissRequest = { categoryMenu = false },
                    ) {
                        Text(
                            tr("Categorías"),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                        )
                        categories.forEach { category ->
                            DropdownMenuItem(
                                text = {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        PlaceMarkerAvatar(
                                            category = category,
                                            imageModel = category.imagePath?.let { imageModels[it] },
                                            size = 24,
                                        )
                                        Spacer(Modifier.width(8.dp))
                                        Text(category.displayName(LocalAppLanguage.current == "en"))
                                    }
                                },
                                onClick = {
                                    selectedSlug = category.slug
                                    categoryMenu = false
                                },
                            )
                        }
                        if (personalMarkers.isNotEmpty()) {
                            HorizontalDivider()
                            Text(
                                tr("Mis marcadores"),
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            )
                            personalMarkers.forEach { category ->
                                DropdownMenuItem(
                                    text = {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            PlaceMarkerAvatar(
                                                category = category,
                                                imageModel = category.imagePath?.let { imageModels[it] },
                                                size = 24,
                                            )
                                            Spacer(Modifier.width(8.dp))
                                            Text(category.displayName(LocalAppLanguage.current == "en"))
                                        }
                                    },
                                    onClick = {
                                        selectedSlug = category.slug
                                        categoryMenu = false
                                    },
                                )
                            }
                        }
                        HorizontalDivider()
                        DropdownMenuItem(
                            text = {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        Icons.Default.Add,
                                        contentDescription = null,
                                        modifier = Modifier.size(22.dp),
                                        tint = MaterialTheme.colorScheme.primary,
                                    )
                                    Spacer(Modifier.width(8.dp))
                                    Text(
                                        tr("Nuevo marcador"),
                                        color = MaterialTheme.colorScheme.primary,
                                    )
                                }
                            },
                            onClick = {
                                categoryMenu = false
                                showMarkerDialog = true
                            },
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it },
                    label = { Text(tr("Dirección")) },
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp),
                )
                Spacer(Modifier.height(4.dp))
                TextButton(
                    onClick = {
                        vm.resolveAddress(latitude, longitude) { resolved ->
                            if (resolved != null) address = resolved
                        }
                    },
                ) { Text(tr("Obtener dirección del punto")) }
                Spacer(Modifier.height(4.dp))
                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text(tr("Descripción")) },
                    modifier = Modifier.fillMaxWidth(),
                    minLines = 3,
                    shape = RoundedCornerShape(12.dp),
                )
                Spacer(Modifier.height(10.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(tr("Favorito"), modifier = Modifier.weight(1f))
                    Switch(checked = favorite, onCheckedChange = { favorite = it })
                }
                Spacer(Modifier.height(16.dp))
                Button(
                    onClick = {
                        if (name.trim().isEmpty()) {
                            localError = com.nortia.app.i18n.Strings.tr("Escribe un título para el lugar.")
                            return@Button
                        }
                        val categoryId = allCategories.firstOrNull { it.slug == selectedSlug }?.id
                        vm.savePlace(
                            id = place?.id,
                            name = name,
                            description = description.takeIf { it.isNotBlank() },
                            categoryId = categoryId,
                            latitude = latitude,
                            longitude = longitude,
                            address = address.takeIf { it.isNotBlank() },
                            isFavorite = favorite,
                            fromPlaces = args.fromPlaces,
                        )
                    },
                    enabled = !loading,
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                    shape = RoundedCornerShape(12.dp),
                ) {
                    if (loading) CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                    else Text(tr("Guardar lugar"))
                }
                Spacer(Modifier.height(24.dp))
            }
            if (showMarkerDialog) {
                PlaceMarkerEditorDialog(
                    vm = vm,
                    marker = null,
                    personalCount = personalMarkers.size,
                    onClose = { showMarkerDialog = false },
                    onSaved = { created ->
                        created?.let { selectedSlug = it.slug }
                        showMarkerDialog = false
                    },
                )
            }
        }
    }
}

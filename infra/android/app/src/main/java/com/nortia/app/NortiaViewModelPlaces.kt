package com.nortia.app

import androidx.lifecycle.viewModelScope
import com.nortia.app.data.ApiClient
import com.nortia.app.data.ApiException
import com.nortia.app.data.AppConfig
import com.nortia.app.data.GeoPoint
import com.nortia.app.data.OfflineQueue
import com.nortia.app.data.QueueFailure
import com.nortia.app.data.writeTextAtomic
import com.nortia.app.data.Poi
import com.nortia.app.data.SavedPlace
import com.nortia.app.data.optStringOrNull
import com.nortia.app.i18n.Strings
import com.nortia.app.worker.SyncWorker
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

// ── Lugares y fotos ─────────────────────────────────────────────────────

internal fun NortiaViewModel.isNetworkFailure(e: Exception): Boolean {
    if (OfflineQueue.failureKind(e) != QueueFailure.REJECTED) return true
    if ((e as? ApiException)?.status != null) return false
    val m = e.message.orEmpty().lowercase()
    return m.contains("sin conexión") || m.contains("no pudimos conectar") ||
        m.contains("no está disponible") || m.contains("timeout") || m.contains("network") ||
        m.contains("offline") || m.contains("connection") || m.contains("unavailable")
}

internal fun NortiaViewModel.placesCacheFile(): File = File(app.filesDir, "saved_places_cache.json")

internal fun NortiaViewModel.savePlacesCache(list: List<SavedPlace>) {
    try {
        val arr = JSONArray()
        for (place in list) {
            arr.put(
                JSONObject()
                    .put("id", place.id)
                    .put("name", place.name)
                    .put("description", place.description ?: JSONObject.NULL)
                    .put("categoryId", place.categoryId ?: JSONObject.NULL)
                    .put("categoryName", place.categoryName ?: JSONObject.NULL)
                    .put("categoryNameEn", place.categoryNameEn ?: JSONObject.NULL)
                    .put("categorySlug", place.categorySlug ?: JSONObject.NULL)
                    .put("categoryIcon", place.categoryIcon ?: JSONObject.NULL)
                    .put("categoryImagePath", place.categoryImagePath ?: JSONObject.NULL)
                    .put("latitude", place.latitude)
                    .put("longitude", place.longitude)
                    .put("address", place.address ?: JSONObject.NULL)
                    .put("isFavorite", place.isFavorite)
                    .put("photoPaths", JSONArray(place.photoPaths)),
            )
        }
        placesCacheFile().writeTextAtomic(arr.toString())
    } catch (_: Exception) {
    }
}

internal fun NortiaViewModel.loadPlacesCache(): List<SavedPlace> {
    return try {
        val file = placesCacheFile()
        if (!file.exists()) emptyList() else {
            val arr = JSONArray(file.readText())
            val result = ArrayList<SavedPlace>(arr.length())
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val photos = item.optJSONArray("photoPaths")
                val paths = ArrayList<String>()
                if (photos != null) for (j in 0 until photos.length()) paths.add(photos.optString(j))
                result.add(
                    SavedPlace(
                        id = item.optString("id"),
                        name = item.optString("name"),
                        description = item.optStringOrNull("description"),
                        categoryId = item.optStringOrNull("categoryId"),
                        categoryName = item.optStringOrNull("categoryName"),
                        categoryNameEn = item.optStringOrNull("categoryNameEn"),
                        categorySlug = item.optStringOrNull("categorySlug"),
                        categoryIcon = item.optStringOrNull("categoryIcon"),
                        categoryImagePath = item.optStringOrNull("categoryImagePath"),
                        latitude = item.optDouble("latitude"),
                        longitude = item.optDouble("longitude"),
                        address = item.optStringOrNull("address"),
                        isFavorite = item.optBoolean("isFavorite", false),
                        photoPaths = paths,
                    ),
                )
            }
            result
        }
    } catch (_: Exception) {
        emptyList()
    }
}

internal fun NortiaViewModel.updatePlacesOptimistic(transform: (List<SavedPlace>) -> List<SavedPlace>) {
    val next = transform(savedPlaces.value)
    savedPlaces.value = next
    savePlacesCache(next)
    map()?.setSavedPlaces(next)
}

/** Mantiene a la vista los cambios de lugares que todavía esperan en la cola. */
internal suspend fun NortiaViewModel.withQueuedPlaces(server: List<SavedPlace>): List<SavedPlace> {
    val queued = withContext(Dispatchers.IO) { OfflineQueue.load(app) }
        .filter { it.userId == null || it.userId == session.value?.userId }
    if (queued.none { it.type.startsWith("place_") }) return server
    val local = (loadPlacesCache() + savedPlaces.value).associateBy { it.id }
    val result = LinkedHashMap(server.associateBy { it.id })
    for (op in queued) {
        val id = op.payload.optString("id")
        when (op.type) {
            "place_upsert" -> local[id]?.let { result[id] = it }
            "place_delete" -> result.remove(id)
            "place_favorite" -> result[id]?.let {
                result[id] = it.copy(isFavorite = op.payload.optBoolean("favorite"))
            }
        }
    }
    return result.values.toList()
}

fun NortiaViewModel.loadSavedPlaces() {
    val current = session.value ?: return
    savedPlacesLoading.value = true
    savedPlacesError.value = null
    viewModelScope.launch {
        try {
            val list = withQueuedPlaces(ApiClient.fetchSavedPlaces(current.accessToken, current.userId))
            savedPlaces.value = list
            savePlacesCache(list)
            map()?.setSavedPlaces(list)
        } catch (e: Exception) {
            val cached = loadPlacesCache()
            if (cached.isNotEmpty() && isNetworkFailure(e)) {
                savedPlaces.value = cached
                map()?.setSavedPlaces(cached)
                savedPlacesError.value = Strings.tr("Sin conexión: mostrando tus lugares guardados en este dispositivo.")
            } else {
                savedPlacesError.value = (e as? ApiException)?.message ?: Strings.tr("No pudimos cargar tus lugares.")
            }
        } finally {
            savedPlacesLoading.value = false
        }
    }
}

fun NortiaViewModel.openPlaceFormFromMap(point: GeoPoint? = selectedPoint.value, initialName: String? = null, initialAddress: String? = null, categorySlug: String? = null) {
    if (session.value == null) {
        say("Inicia sesión para guardar lugares.")
        screen.value = AppScreen.Login
        return
    }
    val target = point ?: map()?.let { GeoPoint(AppConfig.INITIAL_LAT, AppConfig.INITIAL_LNG) }
    screen.value = AppScreen.PlaceForm(
        latitude = target?.lat ?: AppConfig.INITIAL_LAT,
        longitude = target?.lng ?: AppConfig.INITIAL_LNG,
        initialName = initialName,
        initialAddress = initialAddress ?: selectedPoi.value?.address,
        initialCategorySlug = categorySlug ?: selectedPoi.value?.category,
    )
}

fun NortiaViewModel.openPlaceFormFromPoi(poi: Poi) {
    selectedPoint.value = null
    screen.value = AppScreen.PlaceForm(
        latitude = poi.lat,
        longitude = poi.lng,
        initialName = poi.name,
        initialAddress = poi.address,
        initialCategorySlug = poi.category,
    )
}

fun NortiaViewModel.resolveAddress(lat: Double, lng: Double, onResult: (String?) -> Unit) {
    viewModelScope.launch {
        val address = try {
            ApiClient.reverseAddress(lat, lng)
        } catch (_: Exception) {
            null
        }
        onResult(address)
    }
}

fun NortiaViewModel.savePlace(
    id: String?,
    name: String,
    description: String?,
    categoryId: String?,
    latitude: Double,
    longitude: Double,
    address: String?,
    isFavorite: Boolean,
    fromPlaces: Boolean,
) {
    val current = session.value ?: run {
        screen.value = AppScreen.Login
        return
    }
    val placeId = id ?: UUID.randomUUID().toString()
    val effectiveCategoryId = resolveCategoryId(categoryId)
    val matchedCategory = categoryId?.let { cid ->
        allPlaceCategories().firstOrNull { it.id == cid || it.slug == cid }
    }
    val categoryName = matchedCategory?.nameEs
    val existing = savedPlaces.value.firstOrNull { it.id == placeId }
    val optimistic = SavedPlace(
        id = placeId,
        name = name.trim(),
        description = description?.trim()?.takeIf { it.isNotEmpty() },
        categoryId = effectiveCategoryId,
        categoryName = categoryName ?: existing?.categoryName,
        categoryNameEn = matchedCategory?.nameEn ?: existing?.categoryNameEn,
        latitude = latitude,
        longitude = longitude,
        address = address?.trim()?.takeIf { it.isNotEmpty() },
        isFavorite = isFavorite,
        photoPaths = existing?.photoPaths.orEmpty(),
        categorySlug = matchedCategory?.slug ?: existing?.categorySlug,
        categoryIcon = matchedCategory?.icon ?: existing?.categoryIcon,
        categoryImagePath = matchedCategory?.imagePath ?: existing?.categoryImagePath,
    )
    updatePlacesOptimistic { list ->
        if (list.any { it.id == placeId }) list.map { if (it.id == placeId) optimistic else it }
        else listOf(optimistic) + list
    }
    val payload = JSONObject()
        .put("id", placeId)
        .put("name", name)
        .put("description", description ?: JSONObject.NULL)
        .put("categoryId", effectiveCategoryId ?: JSONObject.NULL)
        .put("latitude", latitude)
        .put("longitude", longitude)
        .put("address", address ?: JSONObject.NULL)
        .put("isFavorite", isFavorite)
    savedPlacesLoading.value = true
    viewModelScope.launch {
        try {
            ApiClient.upsertPlace(
                token = current.accessToken,
                userId = current.userId,
                id = placeId,
                name = name,
                description = description,
                categoryId = effectiveCategoryId,
                latitude = latitude,
                longitude = longitude,
                address = address,
                isFavorite = isFavorite,
            )
            say("Lugar guardado.")
            loadSavedPlaces()
            screen.value = if (fromPlaces) AppScreen.Places else AppScreen.Map
        } catch (e: Exception) {
            if (isNetworkFailure(e)) {
                OfflineQueue.enqueue(app, "place_upsert", payload)
                SyncWorker.schedule(app)
                syncPendingCount()
                say("Lugar guardado sin conexión. Se sincronizará al recuperar señal.")
                screen.value = if (fromPlaces) AppScreen.Places else AppScreen.Map
            } else {
                say((e as? ApiException)?.message ?: Strings.tr("No pudimos guardar el lugar."))
                loadSavedPlaces()
            }
        } finally {
            savedPlacesLoading.value = false
        }
    }
}

fun NortiaViewModel.deletePlace(placeId: String) {
    val current = session.value ?: return
    updatePlacesOptimistic { list -> list.filterNot { it.id == placeId } }
    if (screen.value is AppScreen.PlaceDetail) screen.value = AppScreen.Places
    viewModelScope.launch {
        try {
            ApiClient.deletePlace(current.accessToken, placeId)
            say("Lugar eliminado.")
            loadSavedPlaces()
        } catch (e: Exception) {
            if (isNetworkFailure(e)) {
                OfflineQueue.enqueue(app, "place_delete", JSONObject().put("id", placeId))
                SyncWorker.schedule(app)
                syncPendingCount()
                say("Lugar eliminado sin conexión. Se sincronizará al recuperar señal.")
            } else {
                say((e as? ApiException)?.message ?: Strings.tr("No pudimos eliminar el lugar."))
                loadSavedPlaces()
            }
        }
    }
}

fun NortiaViewModel.toggleFavorite(place: SavedPlace) {
    val current = session.value ?: return
    val next = !place.isFavorite
    updatePlacesOptimistic { list ->
        list.map { if (it.id == place.id) it.copy(isFavorite = next) else it }
    }
    viewModelScope.launch {
        try {
            ApiClient.setPlaceFavorite(current.accessToken, place.id, next)
        } catch (e: Exception) {
            if (isNetworkFailure(e)) {
                OfflineQueue.enqueue(
                    app,
                    "place_favorite",
                    JSONObject().put("id", place.id).put("favorite", next),
                )
                SyncWorker.schedule(app)
                syncPendingCount()
            } else {
                loadSavedPlaces()
            }
        }
    }
}

fun NortiaViewModel.loadPhotoUrls(paths: List<String>) {
    val current = session.value ?: return
    val missing = paths.filter { it.isNotBlank() && !photoUrls.value.containsKey(it) }
    if (missing.isEmpty()) return
    viewModelScope.launch {
        val additions = HashMap<String, String>()
        for (path in missing) {
            val url = try {
                ApiClient.signedPhotoUrl(current.accessToken, path)
            } catch (_: Exception) {
                null
            }
            if (url != null) additions[path] = url
        }
        if (additions.isNotEmpty()) {
            photoUrls.value = photoUrls.value + additions
        }
    }
}

fun NortiaViewModel.uploadPhoto(placeId: String, bytes: ByteArray) {
    val current = session.value ?: return
    if (bytes.isEmpty()) {
        say("No pudimos preparar la foto.")
        return
    }
    photoUploading.value = true
    val path = "${current.userId}/$placeId/${UUID.randomUUID()}.jpg"
    viewModelScope.launch {
        try {
            ApiClient.uploadPhotoBytes(current.accessToken, path, bytes)
            ApiClient.insertPhotoMetadata(current.accessToken, current.userId, placeId, path, bytes.size)
            say("Foto subida.")
            loadSavedPlaces()
            loadPhotoUrls(listOf(path))
        } catch (e: Exception) {
            if (isNetworkFailure(e)) {
                OfflineQueue.enqueue(
                    app,
                    "photo_upload",
                    JSONObject()
                        .put("placeId", placeId)
                        .put("path", path)
                        .put("sizeBytes", bytes.size),
                    photoBytes = bytes,
                )
                SyncWorker.schedule(app)
                syncPendingCount()
                say("Foto en cola sin conexión. Se subirá al recuperar señal.")
            } else {
                say((e as? ApiException)?.message ?: Strings.tr("No pudimos subir la foto."))
            }
        } finally {
            photoUploading.value = false
        }
    }
}

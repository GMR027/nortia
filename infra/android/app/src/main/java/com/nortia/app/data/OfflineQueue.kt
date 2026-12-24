package com.nortia.app.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import com.nortia.app.i18n.Strings
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

data class PendingOp(
    val id: String,
    val type: String,
    val payload: JSONObject,
    val photoFile: String? = null,
    val createdAt: String,
    val attempts: Int = 0,
    val lastError: String? = null,
    /** Dueño de la operación: nunca se sube con la cuenta de otra persona. */
    val userId: String? = null,
)

data class QueueFlushResult(
    val remaining: Int,
    val failedPermanently: Int,
    val lastError: String?,
    val retryNetwork: Boolean,
)

enum class QueueFailure { RETRY, SESSION, REJECTED }

object OfflineQueue {
    private const val QUEUE_FILE = "offline_queue.json"
    private const val LAST_ERROR_KEY = "sync.last_error"
    private const val ADMIN_PREFS = "nortia.sync"
    private val mutex = Mutex()

    private fun queueFile(context: Context): File = File(context.filesDir, QUEUE_FILE)
    private fun photoDir(context: Context): File = File(context.filesDir, "queue_photos")

    fun load(context: Context): List<PendingOp> = try {
        val file = queueFile(context)
        if (!file.exists()) emptyList() else {
            val arr = JSONArray(file.readText())
            val result = ArrayList<PendingOp>(arr.length())
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val type = item.optString("type")
                val payload = item.optJSONObject("payload") ?: JSONObject()
                if (type.isBlank()) continue
                result.add(
                    PendingOp(
                        id = item.optString("id", UUID.randomUUID().toString()),
                        type = type,
                        payload = payload,
                        photoFile = item.optStringOrNull("photoFile"),
                        createdAt = item.optString("createdAt"),
                        attempts = item.optInt("attempts", 0),
                        lastError = item.optStringOrNull("lastError"),
                        userId = item.optStringOrNull("userId"),
                    ),
                )
            }
            result
        }
    } catch (_: org.json.JSONException) {
        queueFile(context).setAsideCorrupt()
        emptyList()
    } catch (_: Exception) {
        emptyList()
    }

    private fun save(context: Context, ops: List<PendingOp>) {
        val arr = JSONArray()
        for (op in ops) {
            arr.put(
                JSONObject()
                    .put("id", op.id)
                    .put("type", op.type)
                    .put("payload", op.payload)
                    .put("photoFile", op.photoFile ?: JSONObject.NULL)
                    .put("createdAt", op.createdAt)
                    .put("attempts", op.attempts)
                    .put("lastError", op.lastError ?: JSONObject.NULL)
                    .put("userId", op.userId ?: JSONObject.NULL),
            )
        }
        queueFile(context).writeTextAtomic(arr.toString())
    }

    fun pendingCount(context: Context): Int = load(context).size

    /** Recorridos que siguen esperando en la cola. */
    fun pendingTrackIds(context: Context): Set<String> =
        load(context).filter { it.type == "track_upsert" }.map { it.payload.optString("id") }.toSet()

    fun lastError(context: Context): String? =
        context.getSharedPreferences(ADMIN_PREFS, Context.MODE_PRIVATE).getString(LAST_ERROR_KEY, null)

    private fun setLastError(context: Context, value: String?) {
        context.getSharedPreferences(ADMIN_PREFS, Context.MODE_PRIVATE).edit()
            .putString(LAST_ERROR_KEY, value).apply()
    }

    suspend fun enqueue(
        context: Context,
        type: String,
        payload: JSONObject,
        photoBytes: ByteArray? = null,
    ): PendingOp = withContext(Dispatchers.IO) {
        mutex.withLock {
            val id = UUID.randomUUID().toString()
            var photoFile: String? = null
            if (photoBytes != null) {
                val dir = photoDir(context).apply { mkdirs() }
                val file = File(dir, "$id.jpg")
                file.writeBytes(photoBytes)
                photoFile = file.absolutePath
            }
            val op = PendingOp(
                id = id,
                type = type,
                payload = payload,
                photoFile = photoFile,
                createdAt = java.time.Instant.now().toString(),
                userId = SessionManager.current.value?.userId,
            )
            val ops = load(context) + op
            save(context, ops)
            op
        }
    }

    suspend fun removeByTypePayload(context: Context, type: String, predicate: (JSONObject) -> Boolean) {
        withContext(Dispatchers.IO) {
            mutex.withLock {
                val ops = load(context)
                val kept = ops.filterNot { it.type == type && predicate(it.payload) }
                if (kept.size != ops.size) save(context, kept)
            }
        }
    }

    suspend fun flush(context: Context, token: String, userId: String): QueueFlushResult = withContext(Dispatchers.IO) {
        mutex.withLock {
            val ops = load(context)
            if (ops.isEmpty()) return@withLock QueueFlushResult(0, 0, null, false)
            val remaining = ArrayList<PendingOp>()
            // Si algo de un lugar o recorrido falla, lo que venga detrás del mismo
            // elemento espera: así un cambio viejo no pisa a uno más reciente.
            val blocked = HashSet<String>()
            var failedPermanent = 0
            var lastError: String? = null
            var retryNetwork = false
            var stopped = false
            for (op in ops) {
                val entity = entityKey(op)
                val foreign = op.userId != null && op.userId != userId
                if (stopped || foreign || (entity != null && entity in blocked)) {
                    remaining.add(op)
                    continue
                }
                try {
                    executeOp(context, token, userId, op)
                    op.photoFile?.let { runCatching { File(it).delete() } }
                } catch (e: kotlinx.coroutines.CancellationException) {
                    throw e
                } catch (e: Exception) {
                    val message = e.message ?: Strings.tr("No pudimos sincronizar.")
                    lastError = message
                    // Nunca se descarta: solo la persona puede vaciar la cola.
                    remaining.add(op.copy(attempts = op.attempts + 1, lastError = message))
                    when (failureKind(e)) {
                        QueueFailure.RETRY -> {
                            retryNetwork = true
                            stopped = true
                        }
                        QueueFailure.SESSION -> stopped = true
                        QueueFailure.REJECTED -> {
                            failedPermanent++
                            entity?.let { blocked.add(it) }
                        }
                    }
                }
            }
            save(context, remaining)
            setLastError(context, lastError)
            QueueFlushResult(
                remaining = remaining.size,
                failedPermanently = failedPermanent,
                lastError = lastError,
                retryNetwork = retryNetwork,
            )
        }
    }

    internal fun failureKind(error: Exception): QueueFailure {
        val status = (error as? ApiException)?.status
        return when {
            error is java.io.IOException -> QueueFailure.RETRY
            status == null && (error as? ApiException)?.code == "network" -> QueueFailure.RETRY
            status == null -> QueueFailure.REJECTED
            status == 401 -> QueueFailure.SESSION
            status == 408 || status == 425 || status == 429 || status >= 500 -> QueueFailure.RETRY
            else -> QueueFailure.REJECTED
        }
    }

    internal fun entityKey(op: PendingOp): String? = when (op.type) {
        "photo_upload" -> op.payload.optStringOrNull("placeId")
        "settings_update" -> "settings"
        else -> op.payload.optStringOrNull("id")
    }

    private suspend fun executeOp(context: Context, token: String, userId: String, op: PendingOp) {
        val p = op.payload
        when (op.type) {
            "place_upsert" -> ApiClient.upsertPlace(
                token = token,
                userId = userId,
                id = p.getString("id"),
                name = p.optString("name"),
                description = p.optStringOrNull("description"),
                categoryId = p.optStringOrNull("categoryId"),
                latitude = p.optDouble("latitude"),
                longitude = p.optDouble("longitude"),
                address = p.optStringOrNull("address"),
                isFavorite = p.optBoolean("isFavorite", false),
            )
            "place_delete" -> ApiClient.deletePlace(token, p.getString("id"))
            "place_favorite" -> ApiClient.setPlaceFavorite(token, p.getString("id"), p.optBoolean("favorite"))
            "photo_upload" -> {
                val file = op.photoFile?.let { File(it) }
                if (file == null || !file.exists()) return
                val bytes = file.readBytes()
                val path = p.getString("path")
                val placeId = p.getString("placeId")
                ApiClient.uploadPhotoBytes(token, path, bytes)
                ApiClient.insertPhotoMetadata(
                    token = token,
                    userId = userId,
                    placeId = placeId,
                    path = path,
                    sizeBytes = p.optInt("sizeBytes", bytes.size),
                )
            }
            "track_upsert" -> {
                val profileArr = p.optJSONArray("profile")
                val profile = parseElevationProfile(profileArr)
                val pts = ArrayList<GeoPoint>()
                val arr = p.optJSONArray("points")
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val pair = arr.optJSONArray(i) ?: continue
                        pts.add(GeoPoint(pair.optDouble(1), pair.optDouble(0)))
                    }
                }
                if (pts.size < 2) {
                    // Versiones anteriores encolaban el recorrido sin su trazado.
                    TrackStore.loadLocal(context).firstOrNull { it.id == p.optString("id") }
                        ?.let { pts.clear(); pts.addAll(it.points) }
                }
                if (pts.size < 2) throw ApiException(Strings.tr("El recorrido no tiene trazado para subir."))
                val track = Track(
                    id = p.getString("id"),
                    userId = userId,
                    name = p.optString("name", Strings.tr("Recorrido")),
                    mode = p.optString("mode", "walk"),
                    startedAt = p.getString("startedAt"),
                    endedAt = p.optStringOrNull("endedAt"),
                    distanceM = p.optDouble("distanceM", 0.0),
                    ascentM = p.optDouble("ascentM", 0.0),
                    durationS = p.optInt("durationS", 0),
                    points = pts,
                    elevationProfile = profile,
                    createdAt = p.optString("createdAt"),
                    waypoints = parseWaypoints(p.optJSONArray("waypoints")),
                )
                ApiClient.upsertTrack(token, userId, track)
            }
            "track_delete" -> ApiClient.deleteTrack(token, p.getString("id"))
            "settings_update" -> ApiClient.updateUserSettings(token, userId, p)
            else -> Unit
        }
    }

    suspend fun clear(context: Context) = withContext(Dispatchers.IO) {
        mutex.withLock {
            queueFile(context).delete()
            photoDir(context).listFiles()?.forEach { it.delete() }
            setLastError(context, null)
        }
    }

    fun trackPayload(track: Track): JSONObject {
        val points = JSONArray()
        for (point in track.points) points.put(JSONArray().put(point.lng).put(point.lat))
        return JSONObject()
            .put("id", track.id)
            .put("name", track.name)
            .put("mode", track.mode)
            .put("startedAt", track.startedAt)
            .put("endedAt", track.endedAt ?: JSONObject.NULL)
            .put("distanceM", track.distanceM)
            .put("ascentM", track.ascentM)
            .put("durationS", track.durationS)
            .put("points", points)
            .put("profile", elevationProfileJson(track.elevationProfile))
            .put("waypoints", waypointsJson(track.waypoints))
            .put("createdAt", track.createdAt)
    }
}

package com.nortia.app.data

import android.app.ActivityManager
import android.content.Context
import android.os.Build
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import org.json.JSONObject
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.offline.OfflineManager
import org.maplibre.android.offline.OfflineRegion as MapLibreOfflineRegion
import org.maplibre.android.offline.OfflineRegionError
import org.maplibre.android.offline.OfflineRegionStatus
import org.maplibre.android.offline.OfflineTilePyramidRegionDefinition
import java.io.File
import kotlin.math.floor
import kotlin.math.ln
import kotlin.math.tan

data class LocalOfflineRegion(
    val regionId: String,
    val mapLibreId: Long? = null,
    val slug: String = "",
    val name: String = "",
    val status: String = "queued",
    val progress: Int = 0,
    val downloadedBytes: Long = 0L,
    val totalBytes: Long? = null,
    val lastError: String? = null,
    val updatedAt: Long = System.currentTimeMillis(),
)

object OfflineMapsManager {
    private const val STYLE_DIR = "offline_styles"
    private const val MB = 1024L * 1024L
    const val MAX_REGION_BYTES = 500L * MB
    private const val VECTOR_MAX_ZOOM = 14
    private const val SATELLITE_MAX_ZOOM = 13
    private const val DEM_MAX_ZOOM = 14
    const val OFFLINE_TILE_STYLE = "satellite"

    private var appContext: Context? = null
    private val _states = MutableStateFlow<Map<String, LocalOfflineRegion>>(emptyMap())
    val states: StateFlow<Map<String, LocalOfflineRegion>> = _states
    private val regionsByKey = HashMap<String, MapLibreOfflineRegion>()
    private var loadedOnce = false

    fun init(context: Context) {
        val ctx = context.applicationContext
        appContext = ctx
        copyStyles(ctx)
        if (!loadedOnce) {
            loadedOnce = true
            try {
                OfflineManager.getInstance(ctx).setOfflineMapboxTileCountLimit(100_000L)
            } catch (_: Exception) {
            }
            reloadRegions()
        }
    }

    private fun copyStyles(context: Context) {
        val dir = File(context.filesDir, STYLE_DIR).apply { mkdirs() }
        for (name in listOf("mercedes2013", "dark", "satellite")) {
            val target = File(dir, "$name.json")
            if (target.exists() && target.length() > 100) continue
            try {
                context.assets.open("styles/$name.json").use { input ->
                    target.outputStream().use { output -> input.copyTo(output) }
                }
            } catch (_: Exception) {
            }
        }
    }

    fun styleFileUrl(context: Context, style: String = OFFLINE_TILE_STYLE): String {
        copyStyles(context)
        return OfflineStyleServer.styleUrl(context, style)
    }

    fun quotaBytes(context: Context): Long {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val lowRam = am?.isLowRamDevice == true
        val memoryClass = am?.memoryClass ?: 256
        return when {
            lowRam || memoryClass < 192 -> 200L * MB
            memoryClass >= 512 -> 1000L * MB
            else -> 500L * MB
        }
    }

    fun quotaProfileLabel(context: Context): String {
        val bytes = quotaBytes(context)
        return when (bytes) {
            1000L * MB -> Strings.tr("alto (1 GB)")
            200L * MB -> Strings.tr("bajo (200 MB)")
            else -> Strings.tr("medio (500 MB)")
        }
    }

    fun lonToTile(lon: Double, zoom: Int): Int = floor(((lon + 180.0) / 360.0) * (1 shl zoom)).toInt()
    fun latToTile(lat: Double, zoom: Int): Int {
        val safe = lat.coerceIn(-85.05112878, 85.05112878)
        val rad = Math.toRadians(safe)
        return floor(
            ((1.0 - ln(tan(rad) + 1.0 / kotlin.math.cos(rad)) / Math.PI) / 2.0) * (1 shl zoom),
        ).toInt().coerceIn(0, (1 shl zoom) - 1)
    }

    fun countTiles(bounds: OfflineRegion, minZoom: Int, maxZoom: Int): Long {
        var total = 0L
        val minZ = minZoom.coerceIn(0, 18)
        val maxZ = maxZoom.coerceIn(minZ, 18)
        for (z in minZ..maxZ) {
            val limit = (1 shl z) - 1
            val minX = lonToTile(bounds.minLng, z).coerceIn(0, limit)
            val maxX = lonToTile(bounds.maxLng, z).coerceIn(0, limit)
            val minY = latToTile(bounds.maxLat, z).coerceIn(0, limit)
            val maxY = latToTile(bounds.minLat, z).coerceIn(0, limit)
            val nx = kotlin.math.abs(maxX - minX) + 1
            val ny = kotlin.math.abs(maxY - minY) + 1
            total += nx.toLong() * ny.toLong()
        }
        return total
    }

    fun estimateRegionBytes(bounds: OfflineRegion): Long {
        val vector = countTiles(bounds, bounds.minZoom, minOf(bounds.maxZoom, VECTOR_MAX_ZOOM))
        val satellite = countTiles(bounds, bounds.minZoom, minOf(bounds.maxZoom, SATELLITE_MAX_ZOOM))
        val dem = countTiles(bounds, bounds.minZoom, minOf(bounds.maxZoom, DEM_MAX_ZOOM))
        return (vector * 25_000L + satellite * 10_000L + dem * 25_000L + 512_000L).coerceAtLeast(1L)
    }

    fun formatBytes(bytes: Long): String {
        if (bytes < 1024) return "$bytes B"
        val kb = bytes / 1024.0
        if (kb < 1024) return String.format(java.util.Locale.US, "%.1f KB", kb)
        val mb = kb / 1024.0
        if (mb < 1024) return String.format(java.util.Locale.US, "%.1f MB", mb)
        return String.format(java.util.Locale.US, "%.2f GB", mb / 1024.0)
    }

    private fun update(key: String, transform: (LocalOfflineRegion?) -> LocalOfflineRegion) {
        synchronized(this) {
            val current = _states.value.toMutableMap()
            current[key] = transform(current[key])
            _states.value = current
        }
    }

    fun reloadRegions() {
        val ctx = appContext ?: return
        try {
            OfflineManager.getInstance(ctx).listOfflineRegions(object : OfflineManager.ListOfflineRegionsCallback {
                override fun onList(regions: Array<MapLibreOfflineRegion>?) {
                    val list = regions ?: emptyArray()
                    val next = HashMap<String, LocalOfflineRegion>()
                    val byKey = HashMap<String, MapLibreOfflineRegion>()
                    list.forEach { region ->
                        val meta = try {
                            JSONObject(String(region.metadata ?: ByteArray(0)))
                        } catch (_: Exception) {
                            null
                        }
                        val key = meta?.optString("regionId")?.takeIf { it.isNotBlank() }
                            ?: "local-${region.id}"
                        byKey[key] = region
                        next[key] = LocalOfflineRegion(
                            regionId = key,
                            mapLibreId = region.id,
                            slug = meta?.optString("slug").orEmpty(),
                            name = meta?.optString("name").orEmpty(),
                            status = "paused",
                        )
                    }
                    synchronized(this@OfflineMapsManager) {
                        regionsByKey.clear()
                        regionsByKey.putAll(byKey)
                    }
                    val current = _states.value
                    val merged = HashMap<String, LocalOfflineRegion>()
                    merged.putAll(next)
                    // Conserva estados vivos de progreso que ya conocemos.
                    for ((k, live) in current) {
                        val base = merged[k]
                        if (base != null && (live.status == "downloading" || live.status == "ready" || live.status == "failed")) {
                            merged[k] = live.copy(mapLibreId = base.mapLibreId)
                        }
                    }
                    _states.value = merged
                    byKey.forEach { (key, region) ->
                        observe(key, region)
                        try {
                            region.getStatus(object : MapLibreOfflineRegion.OfflineRegionStatusCallback {
                                override fun onStatus(status: OfflineRegionStatus?) {
                                    status?.let { applyStatus(key, it) }
                                }

                                override fun onError(error: String?) {
                                }
                            })
                        } catch (_: Exception) {
                        }
                    }
                }

                override fun onError(error: String) {
                }
            })
        } catch (_: Exception) {
        }
    }

    fun findRegion(regionId: String): MapLibreOfflineRegion? = synchronized(this) { regionsByKey[regionId] }

    fun startDownload(context: Context, region: OfflineRegion, name: String) {
        init(context)
        val ctx = context.applicationContext
        val key = region.id
        val existing = findRegion(key)
        if (existing != null) {
            update(key) { prev ->
                (prev ?: LocalOfflineRegion(regionId = key, mapLibreId = existing.id, slug = region.slug, name = name))
                    .copy(status = "downloading", lastError = null, updatedAt = System.currentTimeMillis())
            }
            try {
                observe(key, existing)
                existing.setDownloadState(MapLibreOfflineRegion.STATE_ACTIVE)
                existing.getStatus(object : MapLibreOfflineRegion.OfflineRegionStatusCallback {
                    override fun onStatus(status: OfflineRegionStatus?) {
                        status?.let { applyStatus(key, it) }
                    }

                    override fun onError(error: String?) {
                        update(key) { prev ->
                            (prev ?: LocalOfflineRegion(regionId = key, name = name))
                                .copy(status = "failed", lastError = error ?: Strings.tr("Error de descarga"), updatedAt = System.currentTimeMillis())
                        }
                    }
                })
            } catch (e: Exception) {
                update(key) { prev ->
                    (prev ?: LocalOfflineRegion(regionId = key, name = name))
                        .copy(status = "failed", lastError = e.message, updatedAt = System.currentTimeMillis())
                }
            }
            return
        }
        val bounds = LatLngBounds.from(
            region.maxLat,
            region.maxLng,
            region.minLat,
            region.minLng,
        )
        val definition = OfflineTilePyramidRegionDefinition(
            styleFileUrl(ctx, OFFLINE_TILE_STYLE),
            bounds,
            region.minZoom.toDouble(),
            region.maxZoom.toDouble(),
            1.0f,
        )
        val metadata = JSONObject()
            .put("regionId", key)
            .put("slug", region.slug)
            .put("name", name)
            .put("version", region.version)
            .toString()
            .toByteArray(Charsets.UTF_8)
        update(key) {
            LocalOfflineRegion(
                regionId = key,
                slug = region.slug,
                name = name,
                status = "downloading",
                progress = 0,
                totalBytes = estimateRegionBytes(region),
                updatedAt = System.currentTimeMillis(),
            )
        }
        try {
            OfflineManager.getInstance(ctx).createOfflineRegion(
                definition,
                metadata,
                object : OfflineManager.CreateOfflineRegionCallback {
                    override fun onCreate(offlineRegion: MapLibreOfflineRegion) {
                        synchronized(this@OfflineMapsManager) {
                            regionsByKey[key] = offlineRegion
                        }
                        update(key) { prev ->
                            (prev ?: LocalOfflineRegion(regionId = key, name = name))
                                .copy(mapLibreId = offlineRegion.id, status = "downloading", lastError = null, updatedAt = System.currentTimeMillis())
                        }
                        try {
                            observe(key, offlineRegion)
                            offlineRegion.setDownloadState(MapLibreOfflineRegion.STATE_ACTIVE)
                            offlineRegion.getStatus(object : MapLibreOfflineRegion.OfflineRegionStatusCallback {
                                override fun onStatus(status: OfflineRegionStatus?) {
                                    status?.let { applyStatus(key, it) }
                                }

                                override fun onError(error: String?) {
                                }
                            })
                        } catch (e: Exception) {
                            update(key) { prev ->
                                (prev ?: LocalOfflineRegion(regionId = key, name = name))
                                    .copy(status = "failed", lastError = e.message, updatedAt = System.currentTimeMillis())
                            }
                        }
                    }

                    override fun onError(error: String) {
                        update(key) { prev ->
                            (prev ?: LocalOfflineRegion(regionId = key, name = name))
                                .copy(status = "failed", lastError = error, updatedAt = System.currentTimeMillis())
                        }
                    }
                },
            )
        } catch (e: Exception) {
            update(key) { prev ->
                (prev ?: LocalOfflineRegion(regionId = key, name = name))
                    .copy(status = "failed", lastError = e.message, updatedAt = System.currentTimeMillis())
            }
        }
    }

    private fun observe(key: String, region: MapLibreOfflineRegion) {
        try {
            region.setObserver(object : MapLibreOfflineRegion.OfflineRegionObserver {
                override fun onStatusChanged(status: OfflineRegionStatus) {
                    applyStatus(key, status)
                }

                override fun onError(error: OfflineRegionError) {
                    if (error.reason == OfflineRegionError.REASON_SUCCESS ||
                        error.reason == OfflineRegionError.REASON_NOT_FOUND ||
                        error.reason == OfflineRegionError.REASON_CONNECTION
                    ) {
                        // Algunos 404 de teselas opcionales no invalidan la descarga.
                        if (error.reason == OfflineRegionError.REASON_NOT_FOUND) return
                    }
                    update(key) { prev ->
                        (prev ?: LocalOfflineRegion(regionId = key))
                            .copy(
                                status = "failed",
                                lastError = error.message ?: error.reason,
                                updatedAt = System.currentTimeMillis(),
                            )
                    }
                }

                override fun mapboxTileCountLimitExceeded(limit: Long) {
                    update(key) { prev ->
                        (prev ?: LocalOfflineRegion(regionId = key))
                            .copy(
                                status = "failed",
                                lastError = Strings.trf("La región supera el límite de teselas ({0}).", limit),
                                updatedAt = System.currentTimeMillis(),
                            )
                    }
                }
            })
        } catch (_: Exception) {
        }
    }

    private fun applyStatus(key: String, status: OfflineRegionStatus) {
        val total = status.completedResourceCount.coerceAtLeast(1L)
        val required = status.requiredResourceCount
        val progress = if (status.isComplete) 100 else if (required > 0) {
            ((status.completedResourceCount.toDouble() / required.toDouble()) * 100.0)
                .toInt().coerceIn(0, 99)
        } else 0
        val bytes = status.completedResourceSize.coerceAtLeast(0L)
        val state = when {
            status.isComplete -> "ready"
            status.downloadState == MapLibreOfflineRegion.STATE_INACTIVE -> "paused"
            else -> "downloading"
        }
        update(key) { prev ->
            (prev ?: LocalOfflineRegion(regionId = key))
                .copy(
                    status = state,
                    progress = if (state == "ready") 100 else progress,
                    downloadedBytes = bytes,
                    totalBytes = maxOf(prev?.totalBytes ?: 0L, bytes),
                    lastError = if (state == "failed") prev?.lastError else null,
                    updatedAt = System.currentTimeMillis(),
                )
        }
        if (state == "ready" && status.completedResourceSize > 0) {
            // el estado final se conserva en el mapa
        }
    }

    fun pause(regionId: String) {
        val region = findRegion(regionId) ?: return
        try {
            region.setDownloadState(MapLibreOfflineRegion.STATE_INACTIVE)
        } catch (_: Exception) {
        }
        update(regionId) { prev ->
            (prev ?: LocalOfflineRegion(regionId = regionId)).copy(status = "paused", updatedAt = System.currentTimeMillis())
        }
    }

    fun resume(context: Context, region: OfflineRegion) {
        val existing = findRegion(region.id)
        if (existing == null) {
            startDownload(context, region, region.localizedName(AppLocale.current))
            return
        }
        try {
            existing.setDownloadState(MapLibreOfflineRegion.STATE_ACTIVE)
            observe(region.id, existing)
        } catch (_: Exception) {
        }
        update(region.id) { prev ->
            (prev ?: LocalOfflineRegion(regionId = region.id)).copy(status = "downloading", lastError = null, updatedAt = System.currentTimeMillis())
        }
    }

    fun delete(regionId: String, onDone: () -> Unit = {}) {
        val region = findRegion(regionId)
        if (region == null) {
            synchronized(this) {
                regionsByKey.remove(regionId)
                val map = _states.value.toMutableMap()
                map.remove(regionId)
                _states.value = map
            }
            onDone()
            return
        }
        try {
            region.delete(object : MapLibreOfflineRegion.OfflineRegionDeleteCallback {
                override fun onDelete() {
                    synchronized(this@OfflineMapsManager) {
                        regionsByKey.remove(regionId)
                        val map = _states.value.toMutableMap()
                        map.remove(regionId)
                        _states.value = map
                    }
                    onDone()
                }

                override fun onError(error: String) {
                    update(regionId) { prev ->
                        (prev ?: LocalOfflineRegion(regionId = regionId)).copy(lastError = error, updatedAt = System.currentTimeMillis())
                    }
                    onDone()
                }
            })
        } catch (_: Exception) {
            onDone()
        }
    }

    fun clearAmbientCache(context: Context, onDone: (String?) -> Unit = {}) {
        try {
            OfflineManager.getInstance(context.applicationContext).clearAmbientCache(object : OfflineManager.FileSourceCallback {
                override fun onSuccess() = onDone(null)
                override fun onError(message: String) = onDone(message)
            })
        } catch (e: Exception) {
            onDone(e.message)
        }
    }

    fun deleteAllLocal(context: Context, onDone: () -> Unit = {}) {
        val keys = synchronized(this) { regionsByKey.keys.toList() }
        if (keys.isEmpty()) {
            onDone()
            return
        }
        var pending = keys.size
        for (key in keys) {
            delete(key) {
                pending--
                if (pending <= 0) onDone()
            }
        }
    }
}

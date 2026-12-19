package com.nortia.app.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.StatFs
import com.nortia.app.i18n.Strings
import com.valhalla.valhalla.Valhalla
import com.valhalla.valhalla.ValhallaException
import com.valhalla.valhalla.config.ValhallaConfigFactory
import com.valhalla.valhalla.config.ValhallaConfigManager
import com.valhalla.valhalla.files.ValhallaFile
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Catálogo, descarga e instalación de paquetes de rutas Valhalla en el dispositivo,
 * más el motor local que los usa cuando la zona está cubierta por un paquete instalado.
 */
object RoutePacksManager {
    private const val ROOT_DIR = "route-packs"
    private const val CATALOG_CACHE = "catalog-cache.json"
    private const val INSTALL_META = "install.json"
    private const val RUNTIME_CONFIG = "valhalla-runtime.json"
    private const val DOWNLOAD_BUFFER = 64 * 1024
    private const val FREE_SPACE_FACTOR = 5L
    private const val MIN_FREE_MARGIN = 32L * 1024 * 1024

    private val _installed = MutableStateFlow<Map<String, InstalledRoutePack>>(emptyMap())
    val installed: StateFlow<Map<String, InstalledRoutePack>> = _installed

    private val _downloadState = MutableStateFlow<RoutePackDownloadState?>(null)
    val downloadState: StateFlow<RoutePackDownloadState?> = _downloadState

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .callTimeout(0, TimeUnit.SECONDS)
        .build()

    private val activeInstall = AtomicBoolean(false)
    private val engineLock = Any()
    private var engine: Valhalla? = null
    private var engineKey: String? = null

    @Volatile private var appContext: Context? = null
    @Volatile private var rootDir: File? = null
    @Volatile private var activeCall: Call? = null
    @Volatile private var cancelRequested = false
    @Volatile private var cachedCatalog: List<RoutePackCatalogEntry> = emptyList()

    @Synchronized
    fun init(context: Context) {
        val app = context.applicationContext
        appContext = app
        if (rootDir != null) return
        val base = app.getExternalFilesDir(null) ?: app.filesDir
        val root = File(base, ROOT_DIR)
        root.mkdirs()
        cleanupStaging(root)
        loadInstalled(root)
        cachedCatalog = loadCachedCatalog(root)
        rootDir = root
    }

    fun cachedCatalog(): List<RoutePackCatalogEntry> {
        initIfNeeded()
        return cachedCatalog
    }

    fun hasNetwork(): Boolean {
        val context = appContext ?: return true
        val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return true
        val network = manager.activeNetwork ?: return false
        val capabilities = manager.getNetworkCapabilities(network) ?: return false
        return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    fun coveredPack(origin: GeoPoint, destination: GeoPoint): InstalledRoutePack? =
        _installed.value.values
            .filter { pack ->
                pack.bbox.contains(origin.lat, origin.lng) &&
                    pack.bbox.contains(destination.lat, destination.lng)
            }
            .sortedBy { it.bbox.area() }
            .firstOrNull()

    suspend fun fetchCatalog(): List<RoutePackCatalogEntry> = withContext(Dispatchers.IO) {
        initIfNeeded()
        val root = requireRoot()
        val url = "${AppConfig.PUBLIC_URL.trimEnd('/')}/route-packs/catalog.json"
        val request = Request.Builder()
            .url(url)
            .header("Accept", "application/json")
            .header("User-Agent", "Nortia-Android/${AppConfig.APP_VERSION_NAME}")
            .build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) {
                throw IOException(
                    Strings.trf("No pudimos cargar el catálogo de rutas (HTTP {0}).", response.code),
                )
            }
            val text = response.body?.string().orEmpty()
            val parsed = try {
                RoutePacksParser.parseCatalog(text)
            } catch (e: Exception) {
                throw IOException(Strings.tr("El catálogo de rutas no es válido."), e)
            }
            val cacheFile = File(root, CATALOG_CACHE)
            val tempFile = File(root, "$CATALOG_CACHE.tmp")
            tempFile.writeText(text)
            if (!tempFile.renameTo(cacheFile)) {
                cacheFile.writeText(text)
                tempFile.delete()
            }
            cachedCatalog = parsed
            parsed
        }
    }

    suspend fun install(entry: RoutePackCatalogEntry) = withContext(Dispatchers.IO) {
        initIfNeeded()
        if (!activeInstall.compareAndSet(false, true)) {
            throw IOException(Strings.tr("Ya hay una descarga de rutas en curso."))
        }
        val root = requireRoot()
        val target = File(root, entry.id)
        val archive = File(root, ".tmp-${entry.id}.tar.zst")
        val staging = File(root, ".staging-${entry.id}")
        cancelRequested = false
        try {
            val requiredBytes = (entry.sizeBytes * FREE_SPACE_FACTOR)
                .coerceAtLeast(entry.sizeBytes + MIN_FREE_MARGIN)
            val availableBytes = runCatching { StatFs(root.absolutePath).availableBytes }.getOrDefault(Long.MAX_VALUE)
            if (availableBytes < requiredBytes) {
                throw IOException(
                    Strings.trf(
                        "No hay espacio suficiente para el paquete de rutas. Necesitas aproximadamente {0} libres.",
                        formatBytes(requiredBytes),
                    ),
                )
            }
            archive.delete()
            staging.deleteRecursively()

            _downloadState.value = RoutePackDownloadState(
                packId = entry.id,
                stage = "downloading",
                progress = 0,
                downloadedBytes = 0L,
                totalBytes = entry.sizeBytes,
            )

            val request = Request.Builder()
                .url(entry.downloadUrl(AppConfig.PUBLIC_URL))
                .header("User-Agent", "Nortia-Android/${AppConfig.APP_VERSION_NAME}")
                .build()
            val call = client.newCall(request)
            activeCall = call
            val digest = MessageDigest.getInstance("SHA-256")
            var downloaded = 0L
            var lastProgressUpdate = 0L
            call.execute().use { response ->
                if (!response.isSuccessful) {
                    throw IOException(
                        Strings.trf("La descarga del paquete respondió con HTTP {0}.", response.code),
                    )
                }
                val body = response.body ?: throw IOException(Strings.tr("La descarga del paquete llegó vacía."))
                val contentLength = body.contentLength().takeIf { it > 0 } ?: entry.sizeBytes
                FileOutputStream(archive).use { output ->
                    body.byteStream().use { input ->
                        val buffer = ByteArray(DOWNLOAD_BUFFER)
                        while (true) {
                            if (cancelRequested) throw CancellationException()
                            currentCoroutineContext().ensureActive()
                            val read = input.read(buffer)
                            if (read < 0) break
                            output.write(buffer, 0, read)
                            digest.update(buffer, 0, read)
                            downloaded += read
                            if (downloaded > entry.sizeBytes) {
                                throw IOException(Strings.tr("La descarga superó el tamaño publicado del paquete."))
                            }
                            val now = System.currentTimeMillis()
                            if (now - lastProgressUpdate >= 150) {
                                lastProgressUpdate = now
                                val progress = ((downloaded * 100L) / contentLength.coerceAtLeast(1L))
                                    .coerceIn(0L, 100L)
                                    .toInt()
                                _downloadState.value = RoutePackDownloadState(
                                    packId = entry.id,
                                    stage = "downloading",
                                    progress = progress,
                                    downloadedBytes = downloaded,
                                    totalBytes = contentLength,
                                )
                            }
                        }
                    }
                }
            }
            activeCall = null
            if (cancelRequested) throw CancellationException()
            currentCoroutineContext().ensureActive()

            if (downloaded != entry.sizeBytes) {
                throw IOException(
                    Strings.trf(
                        "La descarga está incompleta ({0} de {1} bytes).",
                        downloaded,
                        entry.sizeBytes,
                    ),
                )
            }
            val actualSha = digest.digest().joinToString("") { "%02x".format(it) }
            if (!actualSha.equals(entry.sha256.trim(), ignoreCase = true)) {
                throw IOException(Strings.tr("El paquete descargado no pasó la verificación SHA-256."))
            }

            _downloadState.value = RoutePackDownloadState(
                packId = entry.id,
                stage = "extracting",
                progress = null,
                downloadedBytes = downloaded,
                totalBytes = entry.sizeBytes,
            )
            if (!staging.mkdirs()) {
                throw IOException(Strings.tr("No pudimos preparar la instalación del paquete de rutas."))
            }
            val activeContext = currentCoroutineContext()
            RoutePackArchive.extractZstdTar(archive, staging) {
                if (cancelRequested) throw CancellationException()
                activeContext.ensureActive()
            }
            currentCoroutineContext().ensureActive()
            RoutePackArchive.validateExtracted(staging, entry.id, entry.version)
            val installed = entry.toInstalled(System.currentTimeMillis())
            File(staging, INSTALL_META).writeText(installed.toJson().toString())

            synchronized(engineLock) { closeEngineLocked() }
            if (target.exists() && !target.deleteRecursively()) {
                throw IOException(Strings.tr("No pudimos reemplazar el paquete de rutas anterior."))
            }
            if (!staging.renameTo(target)) {
                throw IOException(Strings.tr("No pudimos guardar el paquete instalado."))
            }
            _installed.value = _installed.value + (installed.id to installed)
            _downloadState.value = null
        } catch (error: Throwable) {
            activeCall?.cancel()
            activeCall = null
            archive.delete()
            staging.deleteRecursively()
            if (error is CancellationException || cancelRequested) {
                _downloadState.value = null
                throw CancellationException()
            }
            val message = error.message?.takeIf { it.isNotBlank() }
                ?: Strings.tr("No pudimos descargar el paquete de rutas.")
            _downloadState.value = RoutePackDownloadState(
                packId = entry.id,
                stage = "failed",
                progress = null,
                downloadedBytes = 0L,
                totalBytes = entry.sizeBytes,
                error = message,
            )
            throw IOException(message, error)
        } finally {
            activeCall = null
            activeInstall.set(false)
        }
    }

    fun cancelDownload() {
        cancelRequested = true
        activeCall?.cancel()
        _downloadState.value = null
    }

    fun delete(packId: String): Boolean {
        initIfNeeded()
        val root = rootDir ?: return false
        synchronized(engineLock) { closeEngineLocked() }
        val target = File(root, packId)
        val deleted = !target.exists() || target.deleteRecursively()
        if (deleted) {
            _installed.value = _installed.value - packId
            if (_downloadState.value?.packId == packId) _downloadState.value = null
        }
        return deleted
    }

    suspend fun routeLocal(pack: InstalledRoutePack, requestJson: String): String =
        withContext(Dispatchers.IO) {
            try {
                synchronized(engineLock) {
                    engineForLocked(pack).routeRaw(requestJson)
                }
            } catch (error: CancellationException) {
                throw error
            } catch (error: ValhallaException.Internal) {
                val rawMessage = error.message.orEmpty()
                val noRoute = isNoRouteMessage(rawMessage)
                throw LocalRoutingException(
                    noRoute = noRoute,
                    message = if (noRoute) rawMessage else Strings.tr("No pudimos calcular la ruta sin conexión."),
                    cause = error,
                )
            } catch (error: LinkageError) {
                throw LocalRoutingException(
                    noRoute = false,
                    message = Strings.tr("No pudimos calcular la ruta sin conexión."),
                    cause = error,
                )
            } catch (error: Exception) {
                throw LocalRoutingException(
                    noRoute = false,
                    message = error.message ?: Strings.tr("No pudimos calcular la ruta sin conexión."),
                    cause = error,
                )
            }
        }

    private fun isNoRouteMessage(message: String): Boolean {
        val lower = message.lowercase()
        return lower.contains("unconnected") ||
            lower.contains("no path") ||
            lower.contains("no route") ||
            lower.contains("no suitable edges") ||
            lower.contains("unreachable") ||
            lower.contains("could not find")
    }

    private fun engineForLocked(pack: InstalledRoutePack): Valhalla {
        val context = appContext
            ?: throw IllegalStateException(Strings.tr("El paquete de rutas no está inicializado."))
        val key = "${pack.id}@${pack.version}"
        engine?.let { if (engineKey == key) return it }
        closeEngineLocked()

        val dir = File(requireRoot(), pack.id)
        val tar = File(dir, "valhalla_tiles.tar")
        if (!tar.isFile) {
            throw IllegalStateException(Strings.tr("El paquete de rutas está incompleto. Vuelve a descargarlo."))
        }
        val elevation = File(dir, "elevation_data")
        val baseConfig = ValhallaConfigFactory.usingTileExtract(
            tileExtractTar = tar.absolutePath,
            elevationDir = elevation.takeIf { it.isDirectory }?.absolutePath,
        )
        val admin = File(dir, "admins.sqlite")
        val timezone = File(dir, "timezones.sqlite")
        val config = baseConfig.copy(
            mjolnir = baseConfig.mjolnir?.copy(
                admin = admin.takeIf { it.isFile }?.absolutePath,
                timezone = timezone.takeIf { it.isFile }?.absolutePath,
            ),
        )
        val configManager = ValhallaConfigManager(
            context,
            ValhallaFile(context, RUNTIME_CONFIG, dir),
        )
        val created = Valhalla(context, config, configManager)
        engine = created
        engineKey = key
        return created
    }

    private fun closeEngineLocked() {
        runCatching { engine?.close() }
        engine = null
        engineKey = null
    }

    private fun initIfNeeded() {
        val context = appContext ?: return
        if (rootDir == null) init(context)
    }

    private fun requireRoot(): File =
        rootDir ?: throw IllegalStateException("RoutePacksManager no está inicializado.")

    private fun cleanupStaging(root: File) {
        root.listFiles()?.forEach { file ->
            if (file.name.startsWith(".tmp-") || file.name.startsWith(".staging-") ||
                file.name == "$CATALOG_CACHE.tmp"
            ) {
                file.deleteRecursively()
            }
        }
    }

    private fun loadInstalled(root: File) {
        val loaded = HashMap<String, InstalledRoutePack>()
        root.listFiles()?.forEach { dir ->
            if (!dir.isDirectory || dir.name.startsWith(".")) return@forEach
            val meta = File(dir, INSTALL_META)
            if (!meta.isFile) return@forEach
            val required = listOf(
                "valhalla_tiles.tar",
                "admins.sqlite",
                "timezones.sqlite",
                "valhalla.json",
                "manifest.json",
            )
            if (!File(dir, "elevation_data").isDirectory ||
                required.any { !File(dir, it).isFile }
            ) {
                return@forEach
            }
            runCatching {
                InstalledRoutePack.fromJson(JSONObject(meta.readText()))
            }.getOrNull()?.let { loaded[it.id] = it }
        }
        _installed.value = loaded
    }

    private fun loadCachedCatalog(root: File): List<RoutePackCatalogEntry> {
        val file = File(root, CATALOG_CACHE)
        if (!file.isFile) return emptyList()
        return runCatching { RoutePacksParser.parseCatalog(file.readText()) }.getOrDefault(emptyList())
    }

    private fun formatBytes(bytes: Long): String = OfflineMapsManager.formatBytes(bytes)
}

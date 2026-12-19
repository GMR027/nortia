package com.nortia.app.data

import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.json.JSONObject
import com.github.luben.zstd.ZstdInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException

data class RoutePackBBox(
    val minLat: Double,
    val minLng: Double,
    val maxLat: Double,
    val maxLng: Double,
) {
    fun contains(lat: Double, lng: Double): Boolean =
        lat in minLat..maxLat && lng in minLng..maxLng

    fun area(): Double = (maxLat - minLat) * (maxLng - minLng)

    fun toJson(): JSONObject = JSONObject()
        .put("min_lat", minLat)
        .put("min_lng", minLng)
        .put("max_lat", maxLat)
        .put("max_lng", maxLng)

    companion object {
        fun fromJson(value: JSONObject): RoutePackBBox = RoutePackBBox(
            minLat = value.getDouble("min_lat"),
            minLng = value.getDouble("min_lng"),
            maxLat = value.getDouble("max_lat"),
            maxLng = value.getDouble("max_lng"),
        )
    }
}

data class RoutePackCatalogEntry(
    val id: String,
    val slug: String,
    val nameEs: String,
    val nameEn: String,
    val country: String,
    val version: String,
    val bbox: RoutePackBBox,
    val sizeBytes: Long,
    val sha256: String,
    val file: String,
    val url: String,
    val builtAt: String? = null,
    val modes: List<String> = emptyList(),
) {
    fun displayName(english: Boolean): String =
        if (english) nameEn.ifBlank { nameEs } else nameEs.ifBlank { nameEn }

    fun downloadUrl(publicUrl: String): String {
        val value = url.trim()
        return if (value.startsWith("http://") || value.startsWith("https://")) {
            value
        } else {
            publicUrl.trimEnd('/') + "/" + value.trimStart('/')
        }
    }

    fun toInstalled(installedAt: Long): InstalledRoutePack = InstalledRoutePack(
        id = id,
        slug = slug,
        nameEs = nameEs,
        nameEn = nameEn,
        country = country,
        version = version,
        bbox = bbox,
        sizeBytes = sizeBytes,
        sha256 = sha256,
        installedAt = installedAt,
        builtAt = builtAt,
        modes = modes,
    )

    fun toJson(): JSONObject = JSONObject()
        .put("id", id)
        .put("slug", slug)
        .put("name_es", nameEs)
        .put("name_en", nameEn)
        .put("country", country)
        .put("version", version)
        .put("bbox", bbox.toJson())
        .put("size_bytes", sizeBytes)
        .put("sha256", sha256)
        .put("file", file)
        .put("built_at", builtAt ?: JSONObject.NULL)
        .put("modes", modes)
}

data class InstalledRoutePack(
    val id: String,
    val slug: String,
    val nameEs: String,
    val nameEn: String,
    val country: String,
    val version: String,
    val bbox: RoutePackBBox,
    val sizeBytes: Long,
    val sha256: String,
    val installedAt: Long,
    val builtAt: String? = null,
    val modes: List<String> = emptyList(),
) {
    fun displayName(english: Boolean): String =
        if (english) nameEn.ifBlank { nameEs } else nameEs.ifBlank { nameEn }

    fun toCatalogEntry(): RoutePackCatalogEntry = RoutePackCatalogEntry(
        id = id,
        slug = slug,
        nameEs = nameEs,
        nameEn = nameEn,
        country = country,
        version = version,
        bbox = bbox,
        sizeBytes = sizeBytes,
        sha256 = sha256,
        file = "$id-$version.tar.zst",
        url = "/route-packs/$id-$version.tar.zst",
        builtAt = builtAt,
        modes = modes,
    )

    fun toJson(): JSONObject = JSONObject()
        .put("id", id)
        .put("slug", slug)
        .put("name_es", nameEs)
        .put("name_en", nameEn)
        .put("country", country)
        .put("version", version)
        .put("bbox", bbox.toJson())
        .put("size_bytes", sizeBytes)
        .put("sha256", sha256)
        .put("installed_at", installedAt)
        .put("built_at", builtAt ?: JSONObject.NULL)
        .put("modes", modes)

    companion object {
        fun fromJson(value: JSONObject): InstalledRoutePack = InstalledRoutePack(
            id = value.getString("id"),
            slug = value.optString("slug", value.getString("id")),
            nameEs = value.optString("name_es", value.getString("id")),
            nameEn = value.optString("name_en", value.optString("name_es", value.getString("id"))),
            country = value.optString("country", ""),
            version = value.getString("version"),
            bbox = RoutePackBBox.fromJson(value.getJSONObject("bbox")),
            sizeBytes = value.getLong("size_bytes"),
            sha256 = value.getString("sha256"),
            installedAt = value.optLong("installed_at", 0L),
            builtAt = value.optStringOrNull("built_at"),
            modes = value.optJSONArray("modes").asStringList(),
        )
    }
}

data class RoutePackDownloadState(
    val packId: String,
    /** downloading, extracting o failed */
    val stage: String,
    val progress: Int? = null,
    val downloadedBytes: Long = 0L,
    val totalBytes: Long = 0L,
    val error: String? = null,
) {
    val isActive: Boolean get() = stage == "downloading" || stage == "extracting"
}

class LocalRoutingException(
    val noRoute: Boolean,
    message: String,
    cause: Throwable? = null,
) : Exception(message, cause)

object RoutePacksParser {
    fun parseCatalog(json: String): List<RoutePackCatalogEntry> {
        val root = JSONObject(json)
        val regions = root.optJSONArray("regions")
            ?: throw IllegalArgumentException("El catálogo no contiene regiones.")
        val result = ArrayList<RoutePackCatalogEntry>(regions.length())
        for (index in 0 until regions.length()) {
            val item = regions.optJSONObject(index) ?: continue
            result.add(parseEntry(item))
        }
        return result
    }

    private fun parseEntry(item: JSONObject): RoutePackCatalogEntry {
        val bbox = RoutePackBBox.fromJson(
            item.optJSONObject("bbox")
                ?: throw IllegalArgumentException("La región no tiene límites."),
        )
        val sha256 = item.optStringOrNull("sha256")
            ?: throw IllegalArgumentException("La región no tiene SHA-256.")
        return RoutePackCatalogEntry(
            id = item.getString("id"),
            slug = item.optString("slug", item.getString("id")),
            nameEs = item.optString("name_es", item.getString("id")),
            nameEn = item.optString("name_en", item.optString("name_es", item.getString("id"))),
            country = item.optString("country", ""),
            version = item.getString("version"),
            bbox = bbox,
            sizeBytes = item.getLong("size_bytes"),
            sha256 = sha256,
            file = item.optString("file", ""),
            url = item.optString("url", ""),
            builtAt = item.optStringOrNull("built_at"),
            modes = item.optJSONArray("modes").asStringList(),
        )
    }
}

private fun org.json.JSONArray?.asStringList(): List<String> {
    if (this == null) return emptyList()
    val values = ArrayList<String>(length())
    for (index in 0 until length()) {
        val value = optString(index, "")
        if (value.isNotBlank()) values.add(value)
    }
    return values
}

object RoutePackArchive {
    private val REQUIRED_FILES = listOf(
        "valhalla_tiles.tar",
        "admins.sqlite",
        "timezones.sqlite",
        "valhalla.json",
        "manifest.json",
    )

    fun extractZstdTar(
        archive: File,
        destination: File,
        checkCancelled: () -> Unit = {},
    ) {
        val destinationPath = destination.canonicalFile
        FileInputStream(archive).use { fileInput ->
            ZstdInputStream(fileInput).use { zstdInput ->
                TarArchiveInputStream(zstdInput).use { tar ->
                    var entry = tar.nextEntry
                    while (entry != null) {
                        checkCancelled()
                        val name = entry.name.trimStart('/')
                        if (name.isEmpty() || name.contains("..") || name.contains('\\')) {
                            throw IOException("El paquete contiene una ruta no válida.")
                        }
                        val output = File(destination, name).canonicalFile
                        if (output != destinationPath &&
                            !output.path.startsWith(destinationPath.path + File.separator)
                        ) {
                            throw IOException("El paquete intenta escribir fuera de su carpeta.")
                        }
                        when {
                            entry.isDirectory -> output.mkdirs()
                            entry.isFile -> {
                                output.parentFile?.mkdirs()
                                FileOutputStream(output).use { fileOutput ->
                                    val buffer = ByteArray(64 * 1024)
                                    while (true) {
                                        checkCancelled()
                                        val read = tar.read(buffer)
                                        if (read < 0) break
                                        fileOutput.write(buffer, 0, read)
                                    }
                                }
                            }
                            else -> throw IOException("El paquete contiene un tipo de archivo no soportado.")
                        }
                        entry = tar.nextEntry
                    }
                }
            }
        }
    }

    fun validateExtracted(packDir: File, expectedId: String, expectedVersion: String): String {
        for (name in REQUIRED_FILES) {
            if (!File(packDir, name).isFile) {
                throw IOException("El paquete no contiene todos los archivos necesarios.")
            }
        }
        if (!File(packDir, "elevation_data").isDirectory) {
            throw IOException("El paquete no contiene los datos de elevación.")
        }
        val manifest = try {
            JSONObject(File(packDir, "manifest.json").readText())
        } catch (_: Exception) {
            throw IOException("El manifiesto del paquete no es válido.")
        }
        if (manifest.optString("id") != expectedId ||
            manifest.optString("version") != expectedVersion
        ) {
            throw IOException("El manifiesto del paquete no coincide con el catálogo.")
        }
        return manifest.optString("attribution")
    }
}

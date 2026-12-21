package com.nortia.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
import android.graphics.RectF
import java.io.File
import java.util.concurrent.ConcurrentHashMap

private fun argbFromHex(hex: String, fallback: Int): Int {
    val normalized = MapColorProfiles.normalizeHex(hex) ?: return fallback
    return try {
        (0xFF000000L or normalized.removePrefix("#").toLong(16)).toInt()
    } catch (_: Exception) {
        fallback
    }
}

/** Colores personalizables de los iconos de marcadores de lugares. */
data class PoiMarkerColors(
    val background: Int = 0xFF0B1A2B.toInt(),
    val border: Int = 0xFFF2C200.toInt(),
    val icon: Int = 0xFFF2C200.toInt(),
) {
    fun cacheKey(): String =
        "%08X-%08X-%08X".format(background, border, icon)

    companion object {
        fun fromProfile(profile: MapColorProfile?): PoiMarkerColors {
            if (profile == null) return PoiMarkerColors()
            val defaults = PoiMarkerColors()
            return PoiMarkerColors(
                background = argbFromHex(profile.effectiveColor("markerBackground"), defaults.background),
                border = argbFromHex(profile.effectiveColor("markerBorder"), defaults.border),
                icon = argbFromHex(profile.effectiveColor("markerIcon"), defaults.icon),
            )
        }
    }
}

/**
 * Iconos de POI equivalentes a los de la web (Lucide dentro de un círculo
 * personalizable con borde e icono). Las máscaras de glifo viven en assets.
 */
object PoiIcons {
    val iconNames: List<String> = listOf(
        "fuel",
        "hospital",
        "landmark",
        "pill",
        "utensils",
        "bed",
        "shopping-cart",
        "banknote",
        "trees",
        "binoculars",
        "square-parking",
        "zap",
        "map-pin",
    )

    private val knownIcons = iconNames.toSet()
    private val maskCache = ConcurrentHashMap<String, Bitmap>()
    private val bitmapCache = ConcurrentHashMap<String, Bitmap>()

    fun normalize(icon: String?): String {
        val raw = icon?.trim()?.lowercase().orEmpty()
        val mapped = when (raw) {
            "cart" -> "shopping-cart"
            "parking" -> "square-parking"
            else -> raw
        }
        return if (mapped in knownIcons) mapped else "map-pin"
    }

    private fun loadMask(context: Context, icon: String): Bitmap? {
        val name = normalize(icon)
        maskCache[name]?.let { return it }
        return try {
            context.assets.open("poi-icons/masks/$name.png").use { BitmapFactory.decodeStream(it) }?.also {
                maskCache[name] = it
            }
        } catch (_: Exception) {
            null
        }
    }

    fun loadMarkerBitmap(
        context: Context,
        icon: String,
        colors: PoiMarkerColors = PoiMarkerColors(),
    ): Bitmap? {
        val name = normalize(icon)
        val key = "$name|${colors.cacheKey()}"
        bitmapCache[key]?.let { return it }
        val mask = loadMask(context, name) ?: return loadLegacyBitmap(context, name)
        val output = Bitmap.createBitmap(128, 128, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = colors.background
            style = Paint.Style.FILL
        }
        canvas.drawCircle(64f, 64f, 58f, fill)
        val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = colors.border
            style = Paint.Style.STROKE
            strokeWidth = 8f
        }
        canvas.drawCircle(64f, 64f, 58f, stroke)
        val glyph = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            colorFilter = PorterDuffColorFilter(colors.icon, PorterDuff.Mode.SRC_IN)
        }
        canvas.drawBitmap(mask, 0f, 0f, glyph)
        if (bitmapCache.size > 160) bitmapCache.clear()
        bitmapCache[key] = output
        return output
    }

    private fun loadLegacyBitmap(context: Context, name: String): Bitmap? = try {
        context.assets.open("poi-icons/$name.png").use { BitmapFactory.decodeStream(it) }
    } catch (_: Exception) {
        null
    }

    /**
     * Marcador circular para un lugar guardado. Usa la imagen personalizada si
     * existe; si no, el icono integrado de su categoría. Los favoritos invierten
     * los colores del perfil y los pendientes llevan borde discontinuo.
     */
    fun loadSavedPlaceBitmap(
        context: Context,
        icon: String?,
        favorite: Boolean,
        pending: Boolean = false,
        colors: PoiMarkerColors = PoiMarkerColors(),
        imageFile: File? = null,
    ): Bitmap? {
        val name = normalize(icon)
        val imageKey = imageFile?.takeIf { it.exists() && it.length() > 0L }
            ?.let { "${it.absolutePath}|${it.lastModified()}" }
        val key = "saved|${imageKey ?: name}|$favorite|$pending|${colors.cacheKey()}"
        bitmapCache[key]?.let { return it }
        val output = Bitmap.createBitmap(128, 128, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val center = 64f
        val radius = 56f

        val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = if (favorite) colors.border else colors.background
            style = Paint.Style.FILL
        }
        canvas.drawCircle(center, center, radius, fill)

        val decodedImage = imageKey?.let { imageFile }?.let { file ->
            try {
                BitmapFactory.decodeFile(file.absolutePath)
            } catch (_: Exception) {
                null
            }
        }

        if (decodedImage != null) {
            try {
                val clipRadius = 51f
                canvas.save()
                val clipPath = android.graphics.Path().apply {
                    addCircle(center, center, clipRadius, android.graphics.Path.Direction.CW)
                }
                canvas.clipPath(clipPath)
                val scale = maxOf(clipRadius * 2f / decodedImage.width, clipRadius * 2f / decodedImage.height)
                val drawWidth = decodedImage.width * scale
                val drawHeight = decodedImage.height * scale
                val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
                canvas.drawBitmap(
                    decodedImage,
                    null,
                    RectF(
                        center - drawWidth / 2f,
                        center - drawHeight / 2f,
                        center + drawWidth / 2f,
                        center + drawHeight / 2f,
                    ),
                    paint,
                )
            } finally {
                canvas.restore()
                decodedImage.recycle()
            }
        } else {
            val mask = loadMask(context, name) ?: loadLegacyBitmap(context, name)
            if (mask != null) {
                val tint = when {
                    favorite -> colors.background
                    pending -> colors.border
                    else -> colors.icon
                }
                val glyph = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    colorFilter = PorterDuffColorFilter(tint, PorterDuff.Mode.SRC_IN)
                    isFilterBitmap = true
                }
                val glyphSize = 82f
                val left = center - glyphSize / 2f
                canvas.drawBitmap(
                    mask,
                    null,
                    RectF(left, left, left + glyphSize, left + glyphSize),
                    glyph,
                )
            }
        }

        val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = colors.border
            style = Paint.Style.STROKE
            strokeWidth = if (favorite) 9f else 7f
        }
        if (pending) {
            stroke.pathEffect = DashPathEffect(floatArrayOf(13f, 10f), 0f)
        }
        canvas.drawCircle(center, center, radius, stroke)

        if (bitmapCache.size > 200) bitmapCache.clear()
        bitmapCache[key] = output
        return output
    }
}

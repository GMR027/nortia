package com.nortia.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffColorFilter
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
}

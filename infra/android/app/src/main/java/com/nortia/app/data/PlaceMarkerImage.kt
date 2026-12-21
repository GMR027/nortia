package com.nortia.app.data

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import java.io.ByteArrayOutputStream
import java.io.File
import java.security.MessageDigest

class PlaceMarkerImageException(val errorKey: String) : Exception(errorKey)

/**
 * Prepara la imagen de un marcador personal: valida tamaño y dimensiones y la
 * centra en un PNG cuadrado de 256 × 256 con fondo transparente.
 */
object PlaceMarkerImage {
    const val MAX_BYTES = 2 * 1024 * 1024
    const val MIN_DIMENSION = 64
    const val MAX_DIMENSION = 1024
    const val TARGET_SIZE = 256
    const val MAX_NAME_LENGTH = 40
    const val MAX_MARKERS = 50

    /** Devuelve la clave de error (en español) o null si el archivo es válido. */
    fun validateRaw(sizeBytes: Int, width: Int, height: Int): String? {
        if (sizeBytes <= 0 || width <= 0 || height <= 0) {
            return "No pudimos leer la imagen. Prueba con otro archivo."
        }
        if (sizeBytes > MAX_BYTES) {
            return "El archivo supera los 2 MB. Prueba con uno más pequeño."
        }
        if (width < MIN_DIMENSION || height < MIN_DIMENSION || width > MAX_DIMENSION || height > MAX_DIMENSION) {
            return "La imagen debe medir entre 64 y 1024 px por lado."
        }
        return null
    }

    fun isSupportedFormat(bytes: ByteArray): Boolean {
        val png = bytes.size >= 8 &&
            bytes[0] == 0x89.toByte() && bytes[1] == 0x50.toByte() &&
            bytes[2] == 0x4E.toByte() && bytes[3] == 0x47.toByte() &&
            bytes[4] == 0x0D.toByte() && bytes[5] == 0x0A.toByte() &&
            bytes[6] == 0x1A.toByte() && bytes[7] == 0x0A.toByte()
        val webp = bytes.size >= 12 &&
            String(bytes, 0, 4, Charsets.US_ASCII) == "RIFF" &&
            String(bytes, 8, 4, Charsets.US_ASCII) == "WEBP"
        return png || webp
    }

    fun prepare(bytes: ByteArray): ByteArray {
        if (bytes.isEmpty()) {
            throw PlaceMarkerImageException("No pudimos leer la imagen. Prueba con otro archivo.")
        }
        if (bytes.size > MAX_BYTES) {
            throw PlaceMarkerImageException("El archivo supera los 2 MB. Prueba con uno más pequeño.")
        }
        if (!isSupportedFormat(bytes)) {
            throw PlaceMarkerImageException("Usa un archivo PNG o WebP válido.")
        }
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        val dimensionError = validateRaw(bytes.size, bounds.outWidth, bounds.outHeight)
        if (dimensionError != null) {
            // Si las dimensiones no se pudieron leer, el mensaje de tamaño no aplica.
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                throw PlaceMarkerImageException("No pudimos leer la imagen. Prueba con otro archivo.")
            }
            throw PlaceMarkerImageException(dimensionError)
        }

        val decoded = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            ?: throw PlaceMarkerImageException("No pudimos leer la imagen. Prueba con otro archivo.")

        try {
            val output = Bitmap.createBitmap(TARGET_SIZE, TARGET_SIZE, Bitmap.Config.ARGB_8888)
            try {
                val canvas = Canvas(output)
                canvas.drawColor(0x00000000)
                val scale = minOf(TARGET_SIZE.toFloat() / decoded.width, TARGET_SIZE.toFloat() / decoded.height)
                val drawWidth = decoded.width * scale
                val drawHeight = decoded.height * scale
                val left = (TARGET_SIZE - drawWidth) / 2f
                val top = (TARGET_SIZE - drawHeight) / 2f
                val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
                canvas.drawBitmap(
                    decoded,
                    null,
                    RectF(left, top, left + drawWidth, top + drawHeight),
                    paint,
                )

                if (!hasVisiblePixel(output)) {
                    throw PlaceMarkerImageException("La imagen está vacía o es totalmente transparente.")
                }

                val out = ByteArrayOutputStream()
                if (!output.compress(Bitmap.CompressFormat.PNG, 100, out)) {
                    throw PlaceMarkerImageException("No pudimos preparar la imagen. Inténtalo de nuevo.")
                }
                return out.toByteArray()
            } finally {
                output.recycle()
            }
        } finally {
            decoded.recycle()
        }
    }

    private fun hasVisiblePixel(bitmap: Bitmap): Boolean {
        val width = bitmap.width
        val height = bitmap.height
        val row = IntArray(width)
        for (y in 0 until height) {
            bitmap.getPixels(row, 0, width, 0, y, width, 1)
            for (pixel in row) {
                if ((pixel ushr 24) != 0) return true
            }
        }
        return false
    }
}

/** Caché local de las imágenes de marcadores personales para uso sin conexión. */
object PlaceMarkerImageCache {
    private fun dir(context: Context): File = File(context.filesDir, "place_marker_images")

    private fun fileName(path: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(path.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) } + ".png"
    }

    fun fileFor(context: Context, path: String): File = File(dir(context), fileName(path))

    fun readFile(context: Context, path: String): File? {
        if (path.isBlank()) return null
        val file = fileFor(context, path)
        return if (file.exists() && file.length() > 0L) file else null
    }

    fun save(context: Context, path: String, bytes: ByteArray): File? {
        if (path.isBlank() || bytes.isEmpty()) return null
        return try {
            val folder = dir(context).apply { mkdirs() }
            val file = File(folder, fileName(path))
            file.writeBytes(bytes)
            file
        } catch (_: Exception) {
            null
        }
    }

    fun delete(context: Context, path: String) {
        try {
            fileFor(context, path).delete()
        } catch (_: Exception) {
        }
    }

    fun clear(context: Context) {
        try {
            dir(context).listFiles()?.forEach { it.delete() }
        } catch (_: Exception) {
        }
    }
}

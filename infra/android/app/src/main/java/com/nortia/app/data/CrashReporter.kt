package com.nortia.app.data

import android.content.Context
import com.nortia.app.BuildConfig
import org.json.JSONObject
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter

/**
 * Guarda en el teléfono los cierres inesperados y los envía al volver a abrir
 * la app. El informe no lleva cuenta, ubicación ni búsquedas.
 */
object CrashReporter {
    private const val DIRECTORY = "crash_reports"
    private const val MAX_FILES = 5
    private const val MAX_MESSAGE = 500
    private const val MAX_STACK = 6_000

    /** Pantalla visible. Solo su nombre, nunca lo que muestra. */
    @Volatile
    var screen: String = ""

    fun install(context: Context) {
        val app = context.applicationContext
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            // Pase lo que pase aquí, Android debe poder cerrar la app.
            try {
                if (SessionStore(app).errorReportsEnabled) save(directory(app), error)
            } catch (_: Throwable) {
            }
            previous?.uncaughtException(thread, error)
        }
    }

    fun pending(context: Context): List<File> = files(directory(context))

    fun discardAll(context: Context) {
        pending(context).forEach { it.delete() }
    }

    private fun directory(context: Context) = File(context.filesDir, DIRECTORY)

    private fun files(directory: File): List<File> =
        directory.listFiles { file -> file.name.endsWith(".json") }?.sortedBy { it.name }.orEmpty()

    internal fun save(directory: File, error: Throwable, now: Long = System.currentTimeMillis()) {
        directory.mkdirs()
        // Si la app se cierra una y otra vez, bastan los últimos informes.
        files(directory).dropLast(MAX_FILES - 1).forEach { it.delete() }
        File(directory, "$now.json").writeText(report(error).toString())
    }

    internal fun report(error: Throwable): JSONObject {
        val stack = StringWriter().also { error.printStackTrace(PrintWriter(it)) }.toString()
        return JSONObject()
            .put("p_app", "android")
            .put("p_version", "${BuildConfig.VERSION_NAME}+${BuildConfig.VERSION_CODE}")
            .put("p_message", sanitize(error.toString().lineSequence().first()).take(MAX_MESSAGE))
            .put("p_stack", sanitize(stack).take(MAX_STACK))
            .put("p_screen", screen)
    }

    private val rules = listOf(
        Regex("[?#][^\\s\"'`)]+") to "",
        Regex("\\beyJ[\\w-]+(?:\\.[\\w-]+){1,2}") to "[token]",
        Regex("\\bBearer\\s+\\S+", RegexOption.IGNORE_CASE) to "Bearer [token]",
        Regex("[\\w.+-]+(?:@|%40)[\\w-]+(?:\\.[\\w-]+)+", RegexOption.IGNORE_CASE) to "[correo]",
        Regex("\\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\b", RegexOption.IGNORE_CASE) to "[id]",
        Regex("\\b[0-9a-f]{32,}\\b", RegexOption.IGNORE_CASE) to "[id]",
        Regex("-?\\b\\d{1,3}\\.\\d{3,}\\b") to "[n]",
        // Un texto largo entre comillas suele ser contenido, no código.
        Regex("\"[^\"\\n]{25,}\"") to "\"[texto]\"",
        Regex("'[^'\\n]{25,}'") to "'[texto]'",
    )

    /** Mismas reglas que `sanitize.ts` en la web. */
    internal fun sanitize(text: String): String =
        rules.fold(text) { current, (pattern, replacement) -> pattern.replace(current, replacement) }
}

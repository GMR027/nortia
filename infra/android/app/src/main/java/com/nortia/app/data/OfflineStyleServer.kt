package com.nortia.app.data

import android.content.Context
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket

/**
 * Sirve los estilos JSON incluidos en assets por localhost para que el
 * descargador nativo de MapLibre pueda resolverlos al crear regiones offline.
 */
object OfflineStyleServer {
    private const val FIXED_PORT = 39517
    private var serverSocket: ServerSocket? = null
    private var port: Int = 0

    @Synchronized
    fun ensureStarted(context: Context): Int {
        val existing = serverSocket
        if (existing != null && !existing.isClosed && port > 0) return port
        val appContext = context.applicationContext
        val socket = try {
            ServerSocket().apply {
                reuseAddress = true
                bind(InetSocketAddress(InetAddress.getByName("127.0.0.1"), FIXED_PORT))
            }
        } catch (_: Exception) {
            try {
                ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"))
            } catch (_: Exception) {
                null
            }
        } ?: return 0
        serverSocket = socket
        port = socket.localPort
        Thread {
            while (!socket.isClosed) {
                try {
                    val client = socket.accept()
                    Thread {
                        try {
                            client.soTimeout = 3000
                            val input = client.getInputStream()
                            val reader = input.bufferedReader(Charsets.UTF_8)
                            val requestLine = reader.readLine().orEmpty()
                            while (true) {
                                val line = reader.readLine() ?: break
                                if (line.isEmpty()) break
                            }
                            val path = requestLine.split(" ").getOrNull(1).orEmpty()
                            val name = path.substringBefore('?').substringAfterLast('/').removeSuffix(".json")
                            val styleName = when (name) {
                                "mercedes", "mercedes2013" -> "mercedes2013"
                                "dark" -> "dark"
                                "satellite" -> "satellite"
                                else -> "satellite"
                            }
                            val bytes = try {
                                appContext.assets.open("styles/$styleName.json").use { it.readBytes() }
                            } catch (_: Exception) {
                                ByteArray(0)
                            }
                            val status = if (bytes.isEmpty()) "404 Not Found" else "200 OK"
                            val header = "HTTP/1.1 $status\r\n" +
                                "Content-Type: application/json; charset=utf-8\r\n" +
                                "Content-Length: ${bytes.size}\r\n" +
                                "Cache-Control: public, max-age=3600\r\n" +
                                "Connection: close\r\n\r\n"
                            val out = client.getOutputStream()
                            out.write(header.toByteArray(Charsets.UTF_8))
                            if (bytes.isNotEmpty()) out.write(bytes)
                            out.flush()
                        } catch (_: Exception) {
                        } finally {
                            try { client.close() } catch (_: Exception) {}
                        }
                    }.apply {
                        isDaemon = true
                        start()
                    }
                } catch (_: Exception) {
                    if (socket.isClosed) break
                }
            }
        }.apply {
            isDaemon = true
            name = "nortia-style-server"
            start()
        }
        return port
    }

    fun styleUrl(context: Context, style: String): String {
        val p = ensureStarted(context)
        return if (p > 0) "http://127.0.0.1:$p/styles/$style.json" else "asset://styles/$style.json"
    }
}

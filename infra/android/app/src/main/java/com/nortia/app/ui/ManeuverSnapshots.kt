package com.nortia.app.ui

import android.content.Context
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.unit.IntSize
import com.nortia.app.data.Maneuver2DArrow
import com.nortia.app.data.Maneuver2DEngine
import com.nortia.app.data.Maneuver2DGeometry
import com.nortia.app.data.Maneuver2DProjectedPoint
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.async
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONArray
import org.json.JSONObject
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.snapshotter.MapSnapshot
import org.maplibre.android.snapshotter.MapSnapshotter
import kotlin.coroutines.resume
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

internal data class ManeuverSnapshotRequest(
    val geometry: Maneuver2DGeometry,
    val night: Boolean,
    val size: IntSize,
) {
    val contentKey: String get() = "${geometry.id}:${if (night) "night" else "day"}"
}

internal class ManeuverSnapshot(
    val contentKey: String,
    val size: IntSize,
    val image: ImageBitmap,
    val route: List<Maneuver2DProjectedPoint>,
    val action: Maneuver2DArrow?,
    val arrow: Maneuver2DArrow,
) {
    fun fits(size: IntSize): Boolean =
        Maneuver2DEngine.captureFitsFrame(this.size.width, this.size.height, size.width, size.height)
}

/**
 * Capturas del mapa para la vista de maniobra: las guarda, evita repetirlas y
 * permite prepararlas antes de que hagan falta. Se usa desde el hilo principal;
 * [scope] cancela lo pendiente al salir de la navegación.
 */
internal class ManeuverSnapshots(context: Context, private val scope: CoroutineScope) {
    private val context = context.applicationContext
    private val density = context.resources.displayMetrics.density
    private val ready = ArrayList<ManeuverSnapshot>()
    private val running = ArrayList<Pair<ManeuverSnapshotRequest, Deferred<ManeuverSnapshot?>>>()
    private val frames = HashMap<String, IntSize>()

    fun rememberFrame(key: String, size: IntSize) {
        frames[key] = size
    }

    /** Tamaño ya medido para este tipo de recuadro, si la vista se abrió antes. */
    fun frame(key: String): IntSize? = frames[key]

    fun find(request: ManeuverSnapshotRequest): ManeuverSnapshot? {
        val found = ready.firstOrNull { it.contentKey == request.contentKey && it.fits(request.size) } ?: return null
        // Lo último usado es lo último en salir.
        ready.remove(found)
        ready.add(found)
        return found
    }

    suspend fun load(request: ManeuverSnapshotRequest): ManeuverSnapshot? {
        find(request)?.let { return it }
        val pending = running.firstOrNull { (other, _) ->
            other.contentKey == request.contentKey &&
                Maneuver2DEngine.captureFitsFrame(
                    other.size.width, other.size.height, request.size.width, request.size.height,
                )
        }
        if (pending != null) return pending.second.await()

        val job = scope.async { capture(request)?.also(::store) }
        val entry = request to job
        running.add(entry)
        job.invokeOnCompletion { running.remove(entry) }
        return job.await()
    }

    private fun store(snapshot: ManeuverSnapshot) {
        ready.add(snapshot)
        // Sin recycle(): la imagen puede seguir en pantalla durante el fundido.
        while (ready.size > MAX_SNAPSHOTS) ready.removeAt(0)
    }

    private suspend fun capture(request: ManeuverSnapshotRequest): ManeuverSnapshot? =
        withTimeoutOrNull(LABELS_TIMEOUT_MS) { captureOnce(request, labels = true) }
            // Sin conexión pueden faltar las fuentes de texto y MapLibre descarta
            // toda la imagen: mejor el mapa sin nombres que el esquema.
            ?: withTimeoutOrNull(PLAIN_TIMEOUT_MS) { captureOnce(request, labels = false) }

    private suspend fun captureOnce(request: ManeuverSnapshotRequest, labels: Boolean): ManeuverSnapshot? =
        suspendCancellableCoroutine { cont ->
            try {
                val geometry = request.geometry
                // El tamaño va en dp: los grosores y textos del estilo están pensados
                // así, y la densidad solo decide la nitidez.
                val width = (request.size.width / density).roundToInt().coerceAtLeast(120)
                val height = (request.size.height / density).roundToInt().coerceAtLeast(90)
                val ratio = min(
                    density.coerceIn(1f, MAX_PIXEL_RATIO),
                    sqrt(MAX_PIXELS / (width.toFloat() * height)),
                ).coerceAtLeast(1f)
                val fit = Maneuver2DEngine.fitCamera(geometry, width.toDouble(), height.toDouble())
                val center = LatLng(fit.centerLat, fit.centerLng)
                val options = MapSnapshotter.Options(width, height)
                    .withStyleJson(ManeuverStyles.json(context, request.night, labels))
                    .withPixelRatio(ratio)
                    .withLogo(false)
                    .withAttribution(false)
                    .withCameraPosition(
                        CameraPosition.Builder()
                            .target(center)
                            .zoom(fit.zoom)
                            .bearing(fit.bearing)
                            .tilt(0.0)
                            .build(),
                    )
                val snapshotter = MapSnapshotter(context, options)
                cont.invokeOnCancellation { runCatching { snapshotter.cancel() } }
                snapshotter.start(
                    object : MapSnapshotter.SnapshotReadyCallback {
                        override fun onSnapshotReady(snapshot: MapSnapshot) {
                            if (!cont.isActive) return
                            cont.resume(runCatching { project(request, snapshot, center) }.getOrNull())
                        }
                    },
                    object : MapSnapshotter.ErrorHandler {
                        override fun onError(error: String) {
                            if (cont.isActive) cont.resume(null)
                        }
                    },
                )
            } catch (_: Exception) {
                if (cont.isActive) cont.resume(null)
            }
        }

    private fun project(
        request: ManeuverSnapshotRequest,
        snapshot: MapSnapshot,
        center: LatLng,
    ): ManeuverSnapshot? {
        // El centro de la cámara cae en el centro de la vista: da la escala entre
        // las coordenadas de la captura y las de pantalla, con cualquier densidad.
        val origin = snapshot.pixelForLatLng(center)
        if (origin.x <= 0f || origin.y <= 0f) return null
        val scaleX = request.size.width / 2f / origin.x
        val scaleY = request.size.height / 2f / origin.y
        val geometry = request.geometry
        val route = geometry.route.map { point ->
            val pixel = snapshot.pixelForLatLng(LatLng(point.lat, point.lng))
            Maneuver2DProjectedPoint(x = pixel.x * scaleX, y = pixel.y * scaleY, distance = point.distance)
        }
        if (route.size < 2) return null
        val arrow = Maneuver2DEngine.pointOnProjectedRoute(route, route.last().distance) ?: return null
        return ManeuverSnapshot(
            contentKey = request.contentKey,
            size = request.size,
            image = snapshot.bitmap.asImageBitmap(),
            route = route,
            action = Maneuver2DEngine.pointOnProjectedRoute(route, geometry.actionDistance),
            arrow = arrow,
        )
    }

    private companion object {
        const val MAX_SNAPSHOTS = 4
        const val MAX_PIXEL_RATIO = 2.5f
        /** Unos 12 MB por imagen como máximo. */
        const val MAX_PIXELS = 3_000_000f
        const val LABELS_TIMEOUT_MS = 5_500L
        const val PLAIN_TIMEOUT_MS = 4_000L
    }
}

private object ManeuverStyles {
    private val cache = HashMap<String, String>()

    @Synchronized
    fun json(context: Context, night: Boolean, labels: Boolean): String {
        val asset = if (night) "maneuver2d-dark" else "maneuver2d"
        return cache.getOrPut("$asset:$labels") {
            val text = context.assets.open("styles/$asset.json").bufferedReader().use { it.readText() }
            if (labels) text else withoutLabels(text)
        }
    }

    private fun withoutLabels(text: String): String {
        val style = JSONObject(text)
        val layers = style.getJSONArray("layers")
        val kept = JSONArray()
        for (index in 0 until layers.length()) {
            val layer = layers.getJSONObject(index)
            if (layer.optString("type") != "symbol") kept.put(layer)
        }
        style.put("layers", kept)
        style.remove("glyphs")
        return style.toString()
    }
}

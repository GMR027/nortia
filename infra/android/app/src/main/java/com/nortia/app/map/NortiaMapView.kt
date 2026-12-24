package com.nortia.app.map

import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.nortia.app.data.AppConfig
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.maps.MapView

@Composable
fun NortiaMapView(
    modifier: Modifier = Modifier,
    initialCamera: CameraPosition? = null,
    onReady: (MapController) -> Unit,
    onRelease: (MapController) -> Unit = {},
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val mapView = remember {
        MapView(context).apply { onCreate(null) }
    }
    var controller by remember { mutableStateOf<MapController?>(null) }
    val readyState by rememberUpdatedState(onReady)
    val releaseState by rememberUpdatedState(onRelease)

    DisposableEffect(lifecycleOwner, mapView) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_START -> mapView.onStart()
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                Lifecycle.Event.ON_STOP -> mapView.onStop()
                Lifecycle.Event.ON_DESTROY -> mapView.onDestroy()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            controller?.let {
                it.destroy()
                releaseState(it)
            }
            controller = null
            try {
                mapView.onPause()
                mapView.onStop()
                mapView.onDestroy()
            } catch (_: Exception) {
            }
        }
    }

    LaunchedEffect(mapView) {
        mapView.getMapAsync { map ->
            map.setCameraPosition(
                initialCamera ?: CameraPosition.Builder()
                    .target(LatLng(AppConfig.INITIAL_LAT, AppConfig.INITIAL_LNG))
                    .zoom(AppConfig.INITIAL_ZOOM)
                    .build(),
            )
            val created = MapController(context, map)
            controller = created
            readyState(created)
        }
    }

    AndroidView(
        factory = { mapView },
        modifier = modifier,
    )
}

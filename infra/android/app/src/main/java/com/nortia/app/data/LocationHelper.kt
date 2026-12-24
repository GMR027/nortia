package com.nortia.app.data

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.core.content.ContextCompat

object LocationHelper {
    fun hasPermission(context: Context): Boolean {
        val fine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        return fine || coarse
    }

    private fun hasFinePermission(context: Context): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED

    @SuppressLint("MissingPermission")
    fun getCurrentLocation(context: Context, callback: (Location?) -> Unit): () -> Unit {
        if (!hasPermission(context)) {
            callback(null)
            return {}
        }
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val last = bestLastKnown(manager)
        if (last != null && System.currentTimeMillis() - last.time < 120_000) {
            callback(last)
            return {}
        }
        var finished = false
        var listener: LocationListener? = null
        var requestedAny = false
        val mainHandler = Handler(Looper.getMainLooper())
        val finish = { location: Location? ->
            if (!finished) {
                finished = true
                if (listener != null) {
                    try {
                        manager.removeUpdates(listener!!)
                    } catch (_: Exception) {
                    }
                }
                mainHandler.removeCallbacksAndMessages(null)
                callback(location ?: last)
            }
        }
        listener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                finish(location)
            }

            override fun onProviderEnabled(provider: String) {}
            override fun onProviderDisabled(provider: String) {}
        }
        val fine = hasFinePermission(context)
        val providers = buildList {
            if (fine) add(LocationManager.GPS_PROVIDER)
            add(LocationManager.NETWORK_PROVIDER)
            if (!fine) add(LocationManager.PASSIVE_PROVIDER)
        }
        for (provider in providers) {
            try {
                if (!manager.isProviderEnabled(provider)) continue
                manager.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
                requestedAny = true
            } catch (_: Exception) {
            }
        }
        if (!requestedAny) {
            finish(last)
            return {}
        }
        mainHandler.postDelayed({ finish(null) }, 9_000L)
        return { finish(null) }
    }

    /** Última ubicación que ya tiene el sistema, sin encender el GPS ni esperar. */
    fun lastKnownLocation(context: Context): Location? {
        if (!hasPermission(context)) return null
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        return bestLastKnown(manager)
    }

    @SuppressLint("MissingPermission")
    private fun bestLastKnown(manager: LocationManager): Location? {
        val locations = ArrayList<Location>()
        for (provider in listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER)) {
            try {
                manager.getLastKnownLocation(provider)?.let { locations.add(it) }
            } catch (_: Exception) {
            }
        }
        return locations.maxByOrNull { it.time }
    }

    /** Hay permiso y al menos un proveedor de ubicación encendido. */
    fun isAvailable(context: Context): Boolean {
        if (!hasPermission(context)) return false
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        return listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER).any {
            try { manager.isProviderEnabled(it) } catch (_: Exception) { false }
        }
    }

    /**
     * Escucha GPS y red a la vez: si el GPS está apagado al empezar, las lecturas
     * llegan solas en cuanto se enciende. La red solo se usa mientras no haya GPS.
     */
    @SuppressLint("MissingPermission")
    fun startUpdates(
        context: Context,
        includeLastKnown: Boolean = true,
        onAvailability: (Boolean) -> Unit = {},
        onLocation: (Location) -> Unit,
    ): () -> Unit {
        if (!hasPermission(context)) {
            onAvailability(false)
            return {}
        }
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        var lastGpsAtMs = Long.MIN_VALUE / 2
        val listener = object : LocationListener {
            override fun onLocationChanged(location: Location) {
                val now = SystemClock.elapsedRealtime()
                if (location.provider == LocationManager.GPS_PROVIDER) lastGpsAtMs = now
                else if (now - lastGpsAtMs < GPS_PRIORITY_MS) return
                onLocation(location)
            }

            override fun onProviderEnabled(provider: String) = onAvailability(isAvailable(context))
            override fun onProviderDisabled(provider: String) = onAvailability(isAvailable(context))

            @Deprecated("Android 9 y anteriores todavía lo llaman")
            override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
        }
        if (includeLastKnown) bestLastKnown(manager)?.let { onLocation(it) }
        val providers = buildList {
            if (hasFinePermission(context)) add(LocationManager.GPS_PROVIDER)
            add(LocationManager.NETWORK_PROVIDER)
        }
        for (provider in providers) {
            try {
                manager.requestLocationUpdates(provider, 1_000L, 0f, listener, Looper.getMainLooper())
            } catch (_: Exception) {
                // El teléfono puede no tener este proveedor.
            }
        }
        onAvailability(isAvailable(context))
        return {
            try {
                manager.removeUpdates(listener)
            } catch (_: Exception) {
            }
        }
    }

    private const val GPS_PRIORITY_MS = 10_000L
}

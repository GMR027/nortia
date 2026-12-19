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

    @SuppressLint("MissingPermission")
    fun startUpdates(context: Context, onLocation: (Location) -> Unit): () -> Unit {
        if (!hasPermission(context)) return {}
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val fine = hasFinePermission(context)
        val provider = when {
            fine && manager.isProviderEnabled(LocationManager.GPS_PROVIDER) -> LocationManager.GPS_PROVIDER
            manager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) -> LocationManager.NETWORK_PROVIDER
            else -> null
        } ?: return {}
        val listener = object : LocationListener {
            override fun onLocationChanged(location: Location) = onLocation(location)
            override fun onProviderEnabled(provider: String) {}
            override fun onProviderDisabled(provider: String) {}
        }
        try {
            bestLastKnown(manager)?.let { onLocation(it) }
            manager.requestLocationUpdates(provider, 1_000L, 0f, listener, Looper.getMainLooper())
        } catch (_: Exception) {
            return {}
        }
        return {
            try {
                manager.removeUpdates(listener)
            } catch (_: Exception) {
            }
        }
    }
}

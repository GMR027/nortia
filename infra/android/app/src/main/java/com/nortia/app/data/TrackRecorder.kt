package com.nortia.app.data

import android.location.Location
import java.time.Instant
import kotlin.math.max

enum class TrackRecorderStatus { IDLE, RECORDING, PAUSED }

class TrackRecorder {
    var status: TrackRecorderStatus = TrackRecorderStatus.IDLE
        private set

    private var startedAtMs: Long = 0L
    private var activeSinceMs: Long? = null
    private var accumulatedMs: Long = 0L
    private val points = ArrayList<GeoPoint>()
    private val waypoints = ArrayList<TrackWaypoint>()
    private val samples = ArrayList<ElevationSample>()
    private var lastPoint: GeoPoint? = null
    private var lastHeading: Double? = null
    private var straightSamples = 0
    private var skipFirstAfterResume = false
    private var distanceM = 0.0
    var gpsMode: String = "high"
        private set

    val pointCount: Int get() = points.size
    val distance: Double get() = distanceM
    val currentElevation: Double? get() = samples.lastOrNull()?.ele
    val ascent: Double get() = ascentMeters(buildElevationProfile(samples))
    val currentPoints: List<GeoPoint> get() = points.toList()
    val currentProfile: List<TrackElevationPoint> get() = buildElevationProfile(samples)
    val currentWaypoints: List<TrackWaypoint> get() = waypoints.toList()

    fun start(now: Long = System.currentTimeMillis()) {
        startedAtMs = now
        activeSinceMs = now
        accumulatedMs = 0L
        points.clear()
        waypoints.clear()
        samples.clear()
        lastPoint = null
        lastHeading = null
        straightSamples = 0
        skipFirstAfterResume = false
        distanceM = 0.0
        gpsMode = "high"
        status = TrackRecorderStatus.RECORDING
    }

    fun elapsedSeconds(now: Long = System.currentTimeMillis()): Int {
        val active = activeSinceMs?.let { max(0L, now - it) } ?: 0L
        return max(0, ((accumulatedMs + active) / 1000L).toInt())
    }

    fun pause(now: Long = System.currentTimeMillis()) {
        if (status != TrackRecorderStatus.RECORDING) return
        activeSinceMs?.let { accumulatedMs += max(0L, now - it) }
        activeSinceMs = null
        status = TrackRecorderStatus.PAUSED
    }

    fun resume(now: Long = System.currentTimeMillis()) {
        if (status != TrackRecorderStatus.PAUSED) return
        lastPoint = null
        lastHeading = null
        straightSamples = 0
        gpsMode = "high"
        skipFirstAfterResume = points.isNotEmpty()
        activeSinceMs = now
        status = TrackRecorderStatus.RECORDING
    }

    fun cancel() {
        status = TrackRecorderStatus.IDLE
        activeSinceMs = null
        accumulatedMs = 0L
        points.clear()
        waypoints.clear()
        samples.clear()
        lastPoint = null
        lastHeading = null
        straightSamples = 0
        skipFirstAfterResume = false
        distanceM = 0.0
    }

    fun stop(now: Long = System.currentTimeMillis()): RecordedTrack? {
        if (status == TrackRecorderStatus.IDLE) return null
        if (status == TrackRecorderStatus.RECORDING) {
            activeSinceMs?.let { accumulatedMs += max(0L, now - it) }
        }
        activeSinceMs = null
        status = TrackRecorderStatus.IDLE
        if (points.size < 2) return null
        val durationS = max(1, (accumulatedMs / 1000L).toInt())
        val profile = buildElevationProfile(samples)
        return RecordedTrack(
            startedAt = Instant.ofEpochMilli(startedAtMs).toString(),
            endedAt = Instant.ofEpochMilli(now).toString(),
            distanceM = max(distanceM, trackDistanceM(points)),
            ascentM = ascentMeters(profile),
            durationS = durationS,
            points = points.toList(),
            elevationProfile = profile,
            waypoints = waypoints.toList(),
        )
    }

    /** Procesa una lectura GPS. Devuelve true si agregó un punto. */
    fun onLocation(location: Location, now: Long = System.currentTimeMillis()): Boolean {
        if (status != TrackRecorderStatus.RECORDING) return false
        if (location.latitude !in -90.0..90.0 || location.longitude !in -180.0..180.0) return false
        if (location.hasAccuracy() && location.accuracy > 250f) return false
        val current = GeoPoint(location.latitude, location.longitude)
        val previous = lastPoint
        if (previous == null && skipFirstAfterResume && points.isNotEmpty()) {
            lastPoint = current
            skipFirstAfterResume = false
            return false
        }
        val step = previous?.let { distanceMeters(it, current) } ?: 0.0
        if (previous != null && step < 1.0) return false

        val rawHeading = if (location.hasBearing()) location.bearing.toDouble() else null
        val heading = rawHeading ?: if (previous != null && step > 0.5) bearingDegrees(previous, current) else null
        if (heading != null) {
            val last = lastHeading
            if (last != null && angleDifference(last, heading) < 12.0) straightSamples++ else straightSamples = 0
            lastHeading = heading
        }
        if (rawHeading != null && rawHeading.isFinite() || heading != null) {
            gpsMode = if (location.hasAccuracy() && location.accuracy <= 35f) "high" else "low"
        }

        if (previous != null) distanceM += step
        val altitude = if (location.hasAltitude() && location.altitude.isFinite() &&
            (!location.hasVerticalAccuracy() || location.verticalAccuracyMeters <= 50f)
        ) location.altitude else null
        lastPoint = current
        points.add(current)
        samples.add(
            ElevationSample(
                lng = current.lng,
                lat = current.lat,
                ele = altitude,
                distanceM = distanceM,
                t = Instant.now().toString(),
            ),
        )
        return true
    }

    /** Restaura un estado guardado (por ejemplo tras cerrar la app). */
    fun restore(
        startedAtMs: Long,
        accumulatedMs: Long,
        points: List<GeoPoint>,
        elevationProfile: List<TrackElevationPoint>,
        status: TrackRecorderStatus = TrackRecorderStatus.PAUSED,
        waypoints: List<TrackWaypoint> = emptyList(),
    ) {
        this.startedAtMs = startedAtMs
        this.accumulatedMs = accumulatedMs
        this.activeSinceMs = null
        this.points.clear()
        this.points.addAll(points)
        this.waypoints.clear()
        this.waypoints.addAll(waypoints.take(MAX_TRACK_WAYPOINTS))
        this.samples.clear()
        for (p in elevationProfile) {
            samples.add(ElevationSample(p.lng, p.lat, p.ele, p.d, p.t))
        }
        this.distanceM = elevationProfile.lastOrNull()?.d ?: trackDistanceM(points)
        this.lastPoint = null
        this.skipFirstAfterResume = points.isNotEmpty()
        this.status = status
    }

    fun markWaypoint(label: String? = null): TrackWaypoint? {
        if (status == TrackRecorderStatus.IDLE) return null
        val point = points.lastOrNull() ?: return null
        val clean = label?.trim()?.take(120)?.takeIf { it.isNotEmpty() }
        val waypoint = TrackWaypoint(
            lat = point.lat,
            lng = point.lng,
            label = clean,
            recordedAt = Instant.now().toString(),
        )
        waypoints.add(waypoint)
        if (waypoints.size > MAX_TRACK_WAYPOINTS) waypoints.removeAt(0)
        return waypoint
    }

    fun removeWaypoint(index: Int): Boolean {
        if (index !in waypoints.indices) return false
        waypoints.removeAt(index)
        return true
    }
}

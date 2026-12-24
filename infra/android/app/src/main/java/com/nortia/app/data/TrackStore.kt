package com.nortia.app.data

import com.nortia.app.i18n.Strings

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

object TrackStore {
    private const val TRACKS_FILE = "local_tracks.json"
    private const val ACTIVE_FILE = "active_track.json"
    private const val FINISHED_FILE = "finished_track.json"
    private val activeWriter = Executors.newSingleThreadExecutor()
    private val activeGeneration = AtomicInteger()

    private fun file(context: Context): File = File(context.filesDir, TRACKS_FILE)

    fun loadLocal(context: Context): List<Track> {
        return try {
            val f = file(context)
            if (!f.exists()) emptyList() else {
                val arr = JSONArray(f.readText())
                val result = ArrayList<Track>(arr.length())
                for (i in 0 until arr.length()) {
                    val item = arr.optJSONObject(i) ?: continue
                    val points = ArrayList<GeoPoint>()
                    val ptsArr = item.optJSONArray("points")
                    if (ptsArr != null) {
                        for (j in 0 until ptsArr.length()) {
                            val pair = ptsArr.optJSONArray(j) ?: continue
                            points.add(GeoPoint(pair.optDouble(1), pair.optDouble(0)))
                        }
                    }
                    val profile = parseElevationProfile(item.optJSONArray("elevationProfile"))
                    val waypoints = parseWaypoints(item.optJSONArray("waypoints"))
                    result.add(
                        Track(
                            id = item.optString("id"),
                            userId = item.optStringOrNull("userId"),
                            name = item.optString("name"),
                            mode = item.optString("mode", "walk"),
                            startedAt = item.optString("startedAt"),
                            endedAt = item.optStringOrNull("endedAt"),
                            distanceM = item.optDouble("distanceM", 0.0),
                            ascentM = item.optDouble("ascentM", 0.0),
                            durationS = item.optInt("durationS", 0),
                            points = points,
                            elevationProfile = profile,
                            createdAt = item.optString("createdAt"),
                            pending = item.optBoolean("pending", false),
                            syncError = item.optStringOrNull("syncError"),
                            waypoints = waypoints,
                        ),
                    )
                }
                result
            }
        } catch (_: Exception) {
            file(context).setAsideCorrupt()
            emptyList()
        }
    }

    fun saveLocal(context: Context, tracks: List<Track>) {
        try {
            val arr = JSONArray()
            for (track in tracks) {
                arr.put(trackJson(track))
            }
            file(context).writeTextAtomic(arr.toString())
        } catch (_: Exception) {
        }
    }

    private fun trackJson(track: Track): JSONObject {
        val points = JSONArray()
        for (point in track.points) points.put(JSONArray().put(point.lng).put(point.lat))
        return JSONObject()
            .put("id", track.id)
            .put("userId", track.userId ?: JSONObject.NULL)
            .put("name", track.name)
            .put("mode", track.mode)
            .put("startedAt", track.startedAt)
            .put("endedAt", track.endedAt ?: JSONObject.NULL)
            .put("distanceM", track.distanceM)
            .put("ascentM", track.ascentM)
            .put("durationS", track.durationS)
            .put("points", points)
            .put("elevationProfile", elevationProfileJson(track.elevationProfile))
            .put("waypoints", waypointsJson(track.waypoints))
            .put("createdAt", track.createdAt)
            .put("pending", track.pending)
            .put("syncError", track.syncError ?: JSONObject.NULL)
    }

    fun saveActive(
        context: Context,
        recorder: TrackRecorder,
        startedAtMs: Long,
        name: String = "",
        mode: String = "walk",
    ) {
        // Se copian los datos aquí y se escriben en otro hilo: un recorrido largo
        // tarda en convertirse a JSON y antes frenaba la pantalla en cada lectura.
        val points = recorder.currentPoints
        val profile = recorder.currentProfile
        val waypoints = recorder.currentWaypoints
        val accumulatedMs = recorder.elapsedSeconds() * 1000L
        val status = recorder.status.name
        val generation = activeGeneration.get()
        activeWriter.execute {
            try {
                val json = JSONObject()
                    .put("startedAtMs", startedAtMs)
                    .put("accumulatedMs", accumulatedMs)
                    .put("status", status)
                    .put("name", name)
                    .put("mode", mode)
                    .put("points", pointsJson(points))
                    .put("profile", elevationProfileJson(profile))
                    .put("waypoints", waypointsJson(waypoints))
                    .toString()
                synchronized(activeWriter) {
                    // Si ya terminó o se descartó, no debe reaparecer.
                    if (generation == activeGeneration.get()) {
                        File(context.filesDir, ACTIVE_FILE).writeTextAtomic(json)
                    }
                }
            } catch (_: Exception) {
            }
        }
    }

    fun loadActive(context: Context): JSONObject? {
        return try {
            val f = File(context.filesDir, ACTIVE_FILE)
            if (!f.exists()) null else JSONObject(f.readText())
        } catch (_: Exception) {
            null
        }
    }

    fun clearActive(context: Context) {
        synchronized(activeWriter) {
            activeGeneration.incrementAndGet()
            File(context.filesDir, ACTIVE_FILE).delete()
        }
    }

    fun pendingTrackPayload(track: Track): JSONObject = OfflineQueue.trackPayload(track)

    fun trackFromPayload(userId: String, payload: JSONObject): Track {
        val points = ArrayList<GeoPoint>()
        val arr = payload.optJSONArray("points")
        if (arr != null) {
            for (i in 0 until arr.length()) {
                val pair = arr.optJSONArray(i) ?: continue
                points.add(GeoPoint(pair.optDouble(1), pair.optDouble(0)))
            }
        }
        return Track(
            id = payload.optString("id"),
            userId = userId,
            name = payload.optString("name", Strings.tr("Recorrido")),
            mode = payload.optString("mode", "walk"),
            startedAt = payload.optString("startedAt"),
            endedAt = payload.optStringOrNull("endedAt"),
            distanceM = payload.optDouble("distanceM", 0.0),
            ascentM = payload.optDouble("ascentM", 0.0),
            durationS = payload.optInt("durationS", 0),
            points = points,
            elevationProfile = parseElevationProfile(payload.optJSONArray("profile")),
            createdAt = payload.optString("createdAt"),
            waypoints = parseWaypoints(payload.optJSONArray("waypoints")),
        )
    }

    private fun parsePoints(value: JSONArray?): List<GeoPoint> {
        if (value == null) return emptyList()
        val points = ArrayList<GeoPoint>(value.length())
        for (i in 0 until value.length()) {
            val pair = value.optJSONArray(i) ?: continue
            val lng = pair.optDouble(0, Double.NaN)
            val lat = pair.optDouble(1, Double.NaN)
            if (lng.isFinite() && lat.isFinite()) points.add(GeoPoint(lat, lng))
        }
        return points
    }

    private fun pointsJson(points: List<GeoPoint>): JSONArray {
        val array = JSONArray()
        for (point in points) array.put(JSONArray().put(point.lng).put(point.lat))
        return array
    }

    fun saveFinished(context: Context, finished: FinishedRecording) {
        try {
            val recorded = finished.recorded
            val json = JSONObject()
                .put("name", finished.name)
                .put("mode", finished.mode)
                .put("startedAt", recorded.startedAt)
                .put("endedAt", recorded.endedAt ?: JSONObject.NULL)
                .put("distanceM", recorded.distanceM)
                .put("ascentM", recorded.ascentM)
                .put("durationS", recorded.durationS)
                .put("points", pointsJson(recorded.points))
                .put("profile", elevationProfileJson(recorded.elevationProfile))
                .put("waypoints", waypointsJson(recorded.waypoints))
            File(context.filesDir, FINISHED_FILE).writeTextAtomic(json.toString())
        } catch (_: Exception) {
        }
    }

    fun loadFinished(context: Context): FinishedRecording? {
        return try {
            val file = File(context.filesDir, FINISHED_FILE)
            if (!file.exists()) null else {
                val json = JSONObject(file.readText())
                val recorded = RecordedTrack(
                    startedAt = json.optString("startedAt"),
                    endedAt = json.optStringOrNull("endedAt"),
                    distanceM = json.optDouble("distanceM", 0.0),
                    ascentM = json.optDouble("ascentM", 0.0),
                    durationS = json.optInt("durationS", 0),
                    points = parsePoints(json.optJSONArray("points")),
                    elevationProfile = parseElevationProfile(json.optJSONArray("profile")),
                    waypoints = parseWaypoints(json.optJSONArray("waypoints")),
                )
                if (recorded.points.size < 2) null
                else FinishedRecording(
                    name = json.optString("name"),
                    mode = json.optString("mode", "walk"),
                    recorded = recorded,
                )
            }
        } catch (_: Exception) {
            null
        }
    }

    fun clearFinished(context: Context) {
        try {
            File(context.filesDir, FINISHED_FILE).delete()
        } catch (_: Exception) {
        }
    }
}

package com.nortia.app.data

import com.nortia.app.i18n.Strings

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

object TrackStore {
    private const val TRACKS_FILE = "local_tracks.json"
    private const val ACTIVE_FILE = "active_track.json"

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
                        ),
                    )
                }
                result
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun saveLocal(context: Context, tracks: List<Track>) {
        try {
            val arr = JSONArray()
            for (track in tracks) {
                arr.put(trackJson(track))
            }
            file(context).writeText(arr.toString())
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
        try {
            val points = JSONArray()
            for (point in recorder.currentPoints) points.put(JSONArray().put(point.lng).put(point.lat))
            val json = JSONObject()
                .put("startedAtMs", startedAtMs)
                .put("accumulatedMs", recorder.elapsedSeconds() * 1000L)
                .put("status", recorder.status.name)
                .put("name", name)
                .put("mode", mode)
                .put("points", points)
                .put("profile", elevationProfileJson(recorder.currentProfile))
            File(context.filesDir, ACTIVE_FILE).writeText(json.toString())
        } catch (_: Exception) {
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
        try {
            File(context.filesDir, ACTIVE_FILE).delete()
        } catch (_: Exception) {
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
        )
    }
}

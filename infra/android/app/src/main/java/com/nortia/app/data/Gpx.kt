package com.nortia.app.data

import org.w3c.dom.Element
import com.nortia.app.i18n.Strings
import org.xml.sax.InputSource
import java.io.StringReader
import javax.xml.parsers.DocumentBuilderFactory

const val MAX_GPX_POINTS = 100_000

data class ImportedGpx(
    val name: String,
    val mode: String,
    val pointCount: Int,
    val recorded: RecordedTrack,
    val waypoints: List<TrackWaypoint> = emptyList(),
)

class GpxException(message: String) : Exception(message)

fun modeFromGpxType(type: String?): String {
    val value = (type ?: "").lowercase()
    return when {
        value.contains("ebike") || value.contains("e-bike") -> "ebike"
        value.contains("truck") -> "truck"
        value.contains("bike") || value.contains("cycl") || value.contains("bicycle") -> "bike"
        value.contains("car") || value.contains("driv") -> "car"
        else -> "walk"
    }
}

fun gpxTypeForMode(mode: String): String = when (mode) {
    "bike", "ebike" -> "cycling"
    "car" -> "driving"
    "truck" -> "truck"
    else -> "walking"
}

private fun esc(value: String): String = value
    .replace("&", "&amp;")
    .replace("<", "&lt;")
    .replace(">", "&gt;")
    .replace("\"", "&quot;")
    .replace("'", "&apos;")

/** Construye un GPX 1.1 válido con elevación y tiempos estimados por punto. */
fun exportGpx(track: Track): String {
    val profile = track.elevationProfile.ifEmpty {
        track.points.mapIndexed { index, point ->
            var d = 0.0
            for (i in 1..index) d += distanceMeters(track.points[i - 1], track.points[i])
            TrackElevationPoint(point.lng, point.lat, null, d)
        }
    }.filter { it.lat in -90.0..90.0 && it.lng in -180.0..180.0 && it.d.isFinite() }
    if (profile.size < 2) throw GpxException(Strings.tr("El recorrido no tiene suficientes puntos."))
    val startMs = parseIsoMillis(track.startedAt) ?: System.currentTimeMillis()
    val fallbackMs = when {
        track.durationS > 0 -> track.durationS * 1000L
        track.endedAt != null -> (parseIsoMillis(track.endedAt) ?: startMs) - startMs
        else -> 0L
    }.coerceAtLeast(0L)
    val totalDistance = maxOf(profile.last().d, track.distanceM).coerceAtLeast(0.0001)
    val sb = StringBuilder(profile.size * 96)
    sb.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n")
    sb.append("<gpx version=\"1.1\" creator=\"Nortia\" xmlns=\"http://www.topografix.com/GPX/1/1\">\n")
    sb.append("  <metadata><name>").append(esc(track.name)).append("</name>")
    sb.append("<time>").append(isoFromMillis(startMs)).append("</time></metadata>\n")
    for (waypoint in track.waypoints.take(MAX_TRACK_WAYPOINTS)) {
        if (!waypoint.lat.isFinite() || !waypoint.lng.isFinite() ||
            waypoint.lat !in -90.0..90.0 || waypoint.lng !in -180.0..180.0) continue
        sb.append("  <wpt lat=\"").append(waypoint.lat).append("\" lon=\"").append(waypoint.lng).append("\">")
        waypoint.recordedAt?.let { time -> parseIsoMillis(time)?.let { sb.append("<time>").append(isoFromMillis(it)).append("</time>") } }
        waypoint.label?.trim()?.take(120)?.takeIf { it.isNotEmpty() }?.let { sb.append("<name>").append(esc(it)).append("</name>") }
        sb.append("</wpt>\n")
    }
    sb.append("  <trk><name>").append(esc(track.name)).append("</name><type>")
        .append(esc(gpxTypeForMode(track.mode))).append("</type><trkseg>\n")
    for ((index, point) in profile.withIndex()) {
        val fraction = if (totalDistance > 0) (point.d / totalDistance).coerceIn(0.0, 1.0)
        else if (profile.size > 1) index.toDouble() / (profile.size - 1) else 0.0
        val time = point.t?.takeIf { parseIsoMillis(it) != null }
            ?: isoFromMillis(startMs + (fraction * fallbackMs).toLong())
        sb.append("    <trkpt lat=\"").append(point.lat).append("\" lon=\"").append(point.lng).append("\">")
        point.ele?.let { sb.append("<ele>").append(it).append("</ele>") }
        sb.append("<time>").append(time).append("</time></trkpt>\n")
    }
    sb.append("  </trkseg></trk>\n</gpx>\n")
    return sb.toString()
}

private fun parseIsoMillis(value: String?): Long? {
    if (value.isNullOrBlank()) return null
    return try {
        java.time.Instant.parse(value).toEpochMilli()
    } catch (_: Exception) {
        try {
            java.time.OffsetDateTime.parse(value).toInstant().toEpochMilli()
        } catch (_: Exception) {
            null
        }
    }
}

private fun isoFromMillis(ms: Long): String = java.time.Instant.ofEpochMilli(ms).toString()

/** Parsea GPX 1.0/1.1 y devuelve el primer track con al menos dos puntos. */
fun parseGpx(text: String, fileName: String = "recorrido.gpx"): ImportedGpx {
    val document = try {
        val factory = DocumentBuilderFactory.newInstance().apply {
            isNamespaceAware = false
            try {
                setFeature("http://apache.org/xml/features/disallow-doctype-decl", true)
                setFeature("http://xml.org/sax/features/external-general-entities", false)
                setFeature("http://xml.org/sax/features/external-parameter-entities", false)
            } catch (_: Exception) {
            }
        }
        factory.newDocumentBuilder().parse(InputSource(StringReader(text)))
    } catch (_: Exception) {
        throw GpxException(Strings.tr("El archivo GPX no es válido."))
    }

    val root = document.documentElement ?: throw GpxException(Strings.tr("El archivo GPX está vacío."))
    if (root.tagName.lowercase() != "gpx") throw GpxException(Strings.tr("El archivo no es un GPX."))
    val metadataName = (root.getElementsByTagName("metadata").item(0) as? Element)
        ?.getElementsByTagName("name")?.item(0)?.textContent?.trim()
    val waypointNodes = root.getElementsByTagName("wpt")
    val waypoints = ArrayList<TrackWaypoint>()
    for (i in 0 until waypointNodes.length) {
        if (waypoints.size >= MAX_TRACK_WAYPOINTS) break
        val el = waypointNodes.item(i) as? Element ?: continue
        val lat = el.getAttribute("lat").toDoubleOrNull()
        val lng = el.getAttribute("lon").toDoubleOrNull()
        if (lat == null || lng == null || lat !in -90.0..90.0 || lng !in -180.0..180.0) continue
        val label = el.getElementsByTagName("name")?.item(0)?.textContent?.trim()
            ?.take(120)?.takeIf { it.isNotEmpty() }
        val time = el.getElementsByTagName("time")?.item(0)?.textContent?.trim()
            ?.takeIf { parseIsoMillis(it) != null }
        waypoints.add(TrackWaypoint(lat = lat, lng = lng, label = label, recordedAt = time))
    }
    val tracks = root.getElementsByTagName("trk")
    if (tracks.length == 0) throw GpxException(Strings.tr("El GPX no contiene recorridos."))
    var totalPoints = 0
    for (i in 0 until tracks.length) {
        totalPoints += (tracks.item(i) as? Element)?.getElementsByTagName("trkpt")?.length ?: 0
    }
    if (totalPoints > MAX_GPX_POINTS) throw GpxException(Strings.trf("El GPX tiene demasiados puntos (máximo {0}).", MAX_GPX_POINTS))

    for (t in 0 until tracks.length) {
        val trackEl = tracks.item(t) as? Element ?: continue
        val trackName = trackEl.getElementsByTagName("name")?.item(0)?.textContent?.trim()
        val typeEl = trackEl.getElementsByTagName("type")?.item(0)?.textContent?.trim()
        val mode = modeFromGpxType(typeEl)
        val profile = ArrayList<TrackElevationPoint>()
        val points = ArrayList<GeoPoint>()
        var distance = 0.0
        var previous: GeoPoint? = null
        val segments = trackEl.getElementsByTagName("trkseg")
        for (s in 0 until segments.length) {
            val segment = segments.item(s) as? Element ?: continue
            val trkpts = segment.getElementsByTagName("trkpt")
            previous = null
            for (p in 0 until trkpts.length) {
                val el = trkpts.item(p) as? Element ?: continue
                val lat = el.getAttribute("lat").toDoubleOrNull()
                val lng = el.getAttribute("lon").toDoubleOrNull()
                if (lat == null || lng == null || lat !in -90.0..90.0 || lng !in -180.0..180.0) continue
                val coordinate = GeoPoint(lat, lng)
                if (previous != null) distance += distanceMeters(previous!!, coordinate)
                previous = coordinate
                val ele = el.getElementsByTagName("ele")?.item(0)?.textContent?.trim()?.toDoubleOrNull()
                val time = el.getElementsByTagName("time")?.item(0)?.textContent?.trim()
                    ?.takeIf { parseIsoMillis(it) != null }
                profile.add(TrackElevationPoint(lng, lat, ele, distance, time))
                points.add(coordinate)
            }
        }
        if (points.size < 2) continue
        val firstTime = profile.firstNotNullOfOrNull { it.t }
        val lastTime = profile.lastOrNull { it.t != null }?.t
        val startedMs = parseIsoMillis(firstTime) ?: System.currentTimeMillis()
        val endedMs = parseIsoMillis(lastTime) ?: startedMs
        val durationS = if (firstTime != null && lastTime != null) {
            ((endedMs - startedMs) / 1000.0).toInt().coerceAtLeast(0)
        } else 0
        val baseName = trackEl.getElementsByTagName("name")?.item(0)?.textContent?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?: metadataName?.takeIf { it.isNotEmpty() }
            ?: fileName.removeSuffix(".gpx").trim().ifEmpty { Strings.tr("Recorrido GPX") }
        val name = baseName.take(80)
        return ImportedGpx(
            name = name,
            mode = mode,
            pointCount = points.size,
            recorded = RecordedTrack(
                startedAt = isoFromMillis(startedMs),
                endedAt = isoFromMillis(endedMs),
                distanceM = distance,
                ascentM = ascentMeters(profile),
                durationS = durationS,
                points = points,
                elevationProfile = profile,
                waypoints = waypoints.toList(),
            ),
            waypoints = waypoints.toList(),
        )
    }
    throw GpxException(Strings.tr("El GPX no tiene puntos suficientes."))
}

fun gpxFileName(name: String): String {
    val base = name.replace(Regex("\\.gpx$", RegexOption.IGNORE_CASE), "")
        .trim()
        .replace(Regex("[\\\\/:*?\"<>|]+"), "-")
        .replace(Regex("\\s+"), " ")
        .trim('.')
        .take(80)
    return "${base.ifEmpty { "recorrido" }}.gpx"
}

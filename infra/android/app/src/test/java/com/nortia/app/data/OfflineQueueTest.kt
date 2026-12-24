package com.nortia.app.data

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.io.IOException

class OfflineQueueTest {
    @get:Rule
    val folder = TemporaryFolder()

    private fun failure(status: Int?, code: String? = null) =
        OfflineQueue.failureKind(ApiException("x", code, status))

    @Test
    fun `clasifica los errores sin mirar el texto`() {
        assertEquals(QueueFailure.RETRY, OfflineQueue.failureKind(IOException("x")))
        assertEquals(QueueFailure.RETRY, failure(null, "network"))
        assertEquals(QueueFailure.RETRY, failure(429))
        assertEquals(QueueFailure.RETRY, failure(503))
        assertEquals(QueueFailure.SESSION, failure(401))
        assertEquals(QueueFailure.REJECTED, failure(403))
        assertEquals(QueueFailure.REJECTED, failure(400))
        assertEquals(QueueFailure.REJECTED, failure(null))
    }

    @Test
    fun `el recorrido encolado incluye su trazado`() {
        val points = listOf(GeoPoint(24.1, -110.3), GeoPoint(24.2, -110.4))
        val track = Track(
            id = "t1", userId = "u1", name = "Paseo", mode = "walk",
            startedAt = "2026-12-23T10:00:00Z", endedAt = null,
            distanceM = 10.0, ascentM = 0.0, durationS = 5,
            points = points, elevationProfile = emptyList(), createdAt = "2026-12-23T10:00:00Z",
        )
        val stored = JSONObject(OfflineQueue.trackPayload(track).toString())
        assertEquals(points, TrackStore.trackFromPayload("u1", stored).points)
    }

    @Test
    fun `las operaciones del mismo elemento comparten clave`() {
        fun op(type: String, payload: JSONObject) = PendingOp("1", type, payload, createdAt = "")
        assertEquals("p1", OfflineQueue.entityKey(op("place_upsert", JSONObject().put("id", "p1"))))
        assertEquals("p1", OfflineQueue.entityKey(op("photo_upload", JSONObject().put("placeId", "p1"))))
    }

    @Test
    fun `la escritura atomica reemplaza sin dejar temporales`() {
        val file = File(folder.root, "cola.json")
        file.writeTextAtomic("uno")
        file.writeTextAtomic("dos")
        assertEquals("dos", file.readText())
        assertEquals(listOf("cola.json"), folder.root.list()?.toList())
        file.setAsideCorrupt()
        assertFalse(file.exists())
        assertTrue(File(folder.root, "cola.json.corrupt").exists())
    }

    @Test
    fun `descarta lecturas viejas imprecisas y saltos imposibles`() {
        assertTrue(isUsableFix(12f, 500))
        assertFalse(isUsableFix(180f, 500))
        assertFalse(isUsableFix(12f, 3_600_000))
        assertTrue(isPlausibleStep(30.0, 1_000))
        assertFalse(isPlausibleStep(5_000.0, 1_000))
        assertEquals(2.0, minimumStepM(3f), 0.0)
        assertEquals(12.0, minimumStepM(50f), 0.0)
    }
}

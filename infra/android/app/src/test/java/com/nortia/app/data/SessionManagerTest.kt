package com.nortia.app.data

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Base64
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

class SessionManagerTest {
    private val now = 1_800_000_000_000L

    private fun token(user: String, expiresInS: Long, tag: String = "a"): String {
        val payload = """{"sub":"$user","exp":${now / 1000 + expiresInS},"tag":"$tag"}"""
        return "h.${Base64.getUrlEncoder().withoutPadding().encodeToString(payload.toByteArray())}.s"
    }

    private fun session(token: String, refresh: String) = UserSession(token, refresh, "u1", "a@b.c")

    @After
    fun clean() = SessionManager.onCleared()

    @Test
    fun `no renueva un token vigente ni uno ajeno`() {
        val live = token("u1", 3_000)
        SessionManager.onSaved(session(live, "keep-1"))
        val fail: (UserSession) -> RefreshResult = { error("no debe renovar") }
        assertEquals(live, SessionManager.tokenFor(live, now = now, refresh = fail))
        val other = token("otro", -10)
        assertEquals(other, SessionManager.tokenFor(other, now = now, refresh = fail))
    }

    @Test
    fun `varias peticiones a la vez renuevan una sola vez`() {
        val old = token("u1", 10)
        val fresh = token("u1", 3_600, "b")
        SessionManager.onSaved(session(old, "race-1"))
        val calls = AtomicInteger()
        val pool = Executors.newFixedThreadPool(8)
        val start = CountDownLatch(1)
        val results = (1..8).map {
            pool.submit<String> {
                start.await()
                SessionManager.tokenFor(old, now = now) {
                    calls.incrementAndGet()
                    Thread.sleep(50)
                    RefreshResult.Renewed(session(fresh, "race-2"))
                }
            }
        }
        start.countDown()
        results.forEach { assertEquals(fresh, it.get(5, TimeUnit.SECONDS)) }
        pool.shutdown()
        assertEquals(1, calls.get())
        assertEquals("race-2", SessionManager.current.value?.refreshToken)
    }

    @Test
    fun `una sesion rechazada avisa y no insiste`() {
        val old = token("u1", -10)
        SessionManager.onSaved(session(old, "dead-1"))
        var calls = 0
        repeat(3) {
            assertEquals(old, SessionManager.tokenFor(old, now = now) { calls++; RefreshResult.Rejected })
        }
        assertEquals(1, calls)
        assertTrue(SessionManager.expired.value)
    }

    @Test
    fun `sin red conserva la sesion`() {
        val old = token("u1", -10)
        SessionManager.onSaved(session(old, "net-1"))
        assertEquals(old, SessionManager.tokenFor(old, now = now) { RefreshResult.Unavailable })
        assertFalse(SessionManager.expired.value)
        assertEquals("net-1", SessionManager.current.value?.refreshToken)
    }

    @Test
    fun `cerrar sesion durante la renovacion no la revive`() {
        val old = token("u1", -10)
        SessionManager.onSaved(session(old, "out-1"))
        SessionManager.tokenFor(old, now = now) {
            SessionManager.onCleared()
            RefreshResult.Renewed(session(token("u1", 3_600), "out-2"))
        }
        assertEquals(null, SessionManager.current.value)
    }
}

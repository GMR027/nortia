package com.nortia.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class CrashReporterTest {
    @get:Rule
    val folder = TemporaryFolder()

    @Test
    fun removesPersonalDataAndLocations() {
        val clean = CrashReporter.sanitize(
            """
            ana.perez+x@correo.com lat 24.142612, lng -110.312845
            https://nominatim.org/search?q=calle+5+de+mayo&lat=24.14
            Bearer abc.def.ghi eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl
            5f0c2f3e-1a2b-4c3d-8e9f-001122334455 "Casa de mi abuela en el centro"
            """.trimIndent(),
        )
        for (secret in listOf("ana", "correo.com", "24.14", "110.3", "mayo", "abc.def", "eyJ", "5f0c2f3e", "abuela")) {
            assertFalse("$secret en: $clean", clean.contains(secret))
        }
        assertTrue(clean.contains("https://nominatim.org/search"))
        assertEquals(
            "at com.nortia.app.Foo.bar(SourceFile:123)",
            CrashReporter.sanitize("at com.nortia.app.Foo.bar(SourceFile:123)"),
        )
    }

    @Test
    fun describesTheCrash() {
        CrashReporter.screen = "Navigation"
        val report = CrashReporter.report(IllegalStateException("falla en 24.142612\nmás"))
        assertEquals("android", report.getString("p_app"))
        assertEquals("java.lang.IllegalStateException: falla en [n]", report.getString("p_message"))
        assertEquals("Navigation", report.getString("p_screen"))
        assertTrue(report.getString("p_stack").contains("CrashReporterTest"))
        assertTrue(report.getString("p_stack").length <= 6_000)
    }

    @Test
    fun keepsOnlyTheLatestReports() {
        val directory = folder.root.resolve("crash")
        for (time in 1_001L..1_008L) CrashReporter.save(directory, RuntimeException("x"), now = time)
        assertEquals(
            (1_004L..1_008L).map { "$it.json" },
            directory.list()!!.sorted(),
        )
    }
}

package com.nortia.app

import com.nortia.app.data.AppNotification
import com.nortia.app.data.LegalDocument
import com.nortia.app.data.OfflineRegion
import com.nortia.app.data.PoiCategory
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalizationTest {
    @After
    fun resetLocale() {
        AppLocale.current = "es"
    }

    @Test
    fun normalizesSystemAndLanguageTags() {
        assertEquals("en", AppLocale.normalize("en-US"))
        assertEquals("en", AppLocale.normalize("EN_us"))
        assertEquals("es", AppLocale.normalize("es-MX"))
        assertEquals("es", AppLocale.normalize(null))
        assertEquals("en", AppLocale.languageTag("en"))
        assertEquals("es", AppLocale.languageTag("es"))
        assertEquals("en-US", AppLocale.valhallaLanguage("en"))
        assertEquals("es-ES", AppLocale.valhallaLanguage("es"))
    }

    @Test
    fun translatesCommonUiAndErrors() {
        assertEquals("Settings", Strings.tr("en", "Ajustes"))
        AppLocale.current = "es"
        assertEquals("Quedan 2 km · 5 min", Strings.trf("Quedan {0} · {1}", "2 km", "5 min"))
        assertEquals("New version 0.3.0", Strings.trfIn("en", "Nueva versión {0}", "0.3.0"))
        assertEquals("We could not calculate the route.", Strings.tr("en", "No pudimos calcular la ruta."))
        assertEquals("Ajustes", Strings.tr("es", "Ajustes"))
        assertTrue(Strings.hasEnglish("No pudimos calcular la ruta."))
        assertTrue(Strings.englishEntries().size > 600)
    }

    @Test
    fun localizesBilingualBackendContent() {
        val doc = LegalDocument(
            id = "1", type = "terms", version = "1",
            titleEs = "Términos", titleEn = "Terms",
            contentEs = "Contenido ES", contentEn = "Content EN",
            effectiveAt = "2026-01-01", requiresReacceptance = false,
        )
        assertEquals("Terms", doc.localizedTitle("en"))
        assertEquals("Content EN", doc.localizedContent("en"))
        assertEquals("Términos", doc.localizedTitle("es"))

        val notification = AppNotification(
            id = "n", type = "system", title = "ES", body = "Body ES", linkUrl = null,
            readAt = null, createdAt = "now",
            titleEs = "Título ES", titleEn = "Title EN", bodyEs = "Body ES", bodyEn = "Body EN",
            action = "update_android", versionCode = 3,
        )
        assertEquals("Title EN", notification.localizedTitle("en"))
        assertEquals("Body EN", notification.localizedBody("en"))
        assertEquals("Título ES", notification.localizedTitle("es"))

        val region = OfflineRegion(
            id = "r", slug = "r", nameEs = "Centro", nameEn = "Downtown", ownerId = null,
            minLng = 0.0, minLat = 0.0, maxLng = 1.0, maxLat = 1.0, minZoom = 6, maxZoom = 14,
            version = "1", sizeBytes = 1, sourceUrl = null, isActive = true,
        )
        assertEquals("Downtown", region.localizedName("en"))
        assertEquals("Centro", region.localizedName("es"))

        val category = PoiCategory(
            id = "c", slug = "fuel", nameEs = "Gasolinera", nameEn = "Gas station",
            icon = "fuel", osmTags = emptyMap(),
        )
        assertEquals("Gas station", category.displayName(true))
        assertEquals("Gasolinera", category.displayName(false))
    }
}

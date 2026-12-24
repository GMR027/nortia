package com.nortia.app

import com.nortia.app.data.ApiClient
import com.nortia.app.data.PlaceArea
import com.nortia.app.data.PlaceMarkerImage
import com.nortia.app.data.PoiCategory
import com.nortia.app.data.SupportLink
import com.nortia.app.data.parseSupportLink
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ModelsTest {
    @Test
    fun areaLabelFormatsCityAndState() {
        assertEquals("La Paz, Baja California Sur", PlaceArea("La Paz", "Baja California Sur").label())
        assertEquals("Ciudad de México", PlaceArea("Ciudad de México", "Ciudad de México").label())
        assertEquals("Jalisco", PlaceArea("Jalisco", null).label())
    }

    @Test
    fun supabaseSavedPlacesUrlIsValid() {
        val url = "https://nortia.iguzman.com.mx/sb/rest/v1/saved_places?select=id,name,description,category_id,latitude,longitude,address,is_favorite,photos(object_path,deleted_at),category:poi_categories(name_es,name_en)&user_id=eq.123&order=is_favorite.desc,updated_at.desc"
        val request = okhttp3.Request.Builder().url(url).build()
        assertEquals("id,name,description,category_id,latitude,longitude,address,is_favorite,photos(object_path,deleted_at),category:poi_categories(name_es,name_en)", request.url.queryParameter("select"))
    }

    @Test
    fun detectsPersonalPlaceMarkerCategories() {
        val global = PoiCategory("g", "fuel", "Gasolinera", "Gas station", "fuel", emptyMap())
        val personal = PoiCategory(
            "p", "personal-p", "Casa", "Casa", "map-pin", emptyMap(),
            userId = "user-1", imagePath = "user-1/place-markers/p.png",
        )
        assertFalse(global.isPersonal)
        assertTrue(personal.isPersonal)
    }

    @Test
    fun validatesMarkerImageFormatAndDimensions() {
        val pngHeader = byteArrayOf(
            0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0,
        )
        val webpHeader = byteArrayOf(
            'R'.code.toByte(), 'I'.code.toByte(), 'F'.code.toByte(), 'F'.code.toByte(),
            0, 0, 0, 0,
            'W'.code.toByte(), 'E'.code.toByte(), 'B'.code.toByte(), 'P'.code.toByte(),
        )
        assertTrue(PlaceMarkerImage.isSupportedFormat(pngHeader))
        assertTrue(PlaceMarkerImage.isSupportedFormat(webpHeader))
        assertFalse(PlaceMarkerImage.isSupportedFormat(byteArrayOf(0xFF.toByte(), 0xD8.toByte())))
        assertNull(PlaceMarkerImage.validateRaw(1024, 64, 1024))
        assertEquals(
            "La imagen debe medir entre 64 y 1024 px por lado.",
            PlaceMarkerImage.validateRaw(1024, 32, 256),
        )
        assertEquals(
            "El archivo supera los 2 MB. Prueba con uno más pequeño.",
            PlaceMarkerImage.validateRaw(PlaceMarkerImage.MAX_BYTES + 1, 256, 256),
        )
    }

    @Test
    fun authErrorsAreFriendly() {
        assertEquals("Correo o contraseña incorrectos.", ApiClient.friendlyAuthError(null, "Invalid login credentials"))
        assertEquals("Confirma tu correo antes de entrar.", ApiClient.friendlyAuthError("email_not_confirmed", "x"))
        assertEquals("Ya existe una cuenta con ese correo.", ApiClient.friendlyAuthError("user_already_exists", "x"))
        assertEquals(
            "Debes aceptar los términos y la privacidad para crear la cuenta.",
            ApiClient.friendlyAuthError("legal_required", "x"),
        )
    }

    @Test
    fun supportLinksOpenTheRightInbox() {
        val id = "33ba2a01-6f0f-4089-9f33-f924adc8c1d6"
        assertEquals(SupportLink(id, team = true), parseSupportLink("/support/inbox?ticket=$id"))
        assertEquals(SupportLink(id, team = false), parseSupportLink("/support/tickets?ticket=$id"))
        assertEquals(null, parseSupportLink("https://example.com/support/inbox?ticket=$id"))
        assertEquals(null, parseSupportLink("/support/inbox?ticket=$id&x=1"))
        assertEquals(null, parseSupportLink(null))
    }
}

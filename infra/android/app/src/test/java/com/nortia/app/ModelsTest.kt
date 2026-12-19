package com.nortia.app

import com.nortia.app.data.ApiClient
import com.nortia.app.data.PlaceArea
import org.junit.Assert.assertEquals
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
    fun authErrorsAreFriendly() {
        assertEquals("Correo o contraseña incorrectos.", ApiClient.friendlyAuthError(null, "Invalid login credentials"))
        assertEquals("Confirma tu correo antes de entrar.", ApiClient.friendlyAuthError("email_not_confirmed", "x"))
        assertEquals("Ya existe una cuenta con ese correo.", ApiClient.friendlyAuthError("user_already_exists", "x"))
        assertEquals(
            "Debes aceptar los términos y la privacidad para crear la cuenta.",
            ApiClient.friendlyAuthError("legal_required", "x"),
        )
    }
}

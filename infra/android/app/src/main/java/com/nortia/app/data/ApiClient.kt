package com.nortia.app.data

import android.net.Uri
import com.nortia.app.i18n.AppLocale
import com.nortia.app.i18n.Strings
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.FormBody
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.time.Instant
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.concurrent.TimeUnit

class ApiException(
    message: String,
    val code: String? = null,
    /** Estado HTTP, si el servidor llegó a responder. */
    val status: Int? = null,
) : Exception(message)

data class BBox(val west: Double, val south: Double, val east: Double, val north: Double)

object ApiClient {
    private const val JSON_TYPE = "application/json; charset=utf-8"
    private val JSON_MEDIA = "application/json; charset=utf-8".toMediaType()

    private val authClient: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(35, TimeUnit.SECONDS)
        .writeTimeout(35, TimeUnit.SECONDS)
        .build()

    private val client: OkHttpClient = authClient.newBuilder()
        .addInterceptor { chain -> withFreshSession(chain) }
        .build()

    /** Token de usuario de una petición a Supabase; null si es anónima o de otro servicio. */
    private fun userToken(request: Request): String? {
        if (!request.url.toString().startsWith(AppConfig.SUPABASE_URL)) return null
        return request.header("Authorization")
            ?.removePrefix("Bearer ")
            ?.takeIf { it.isNotBlank() && it != AppConfig.SUPABASE_ANON_KEY }
    }

    /** Renueva la sesión antes de que venza y reintenta una vez si el servidor la rechaza. */
    private fun withFreshSession(chain: okhttp3.Interceptor.Chain): okhttp3.Response {
        val request = chain.request()
        val original = userToken(request) ?: return chain.proceed(request)
        val token = SessionManager.tokenFor(original, refresh = ::refreshBlocking)
        val response = chain.proceed(request.withToken(token))
        if (response.code != 401) return response
        val renewed = SessionManager.tokenFor(token, rejected = true, refresh = ::refreshBlocking)
        if (renewed == token) return response
        response.close()
        return chain.proceed(request.withToken(renewed))
    }

    private fun Request.withToken(token: String): Request =
        newBuilder().header("Authorization", "Bearer $token").build()

    private val routeClient: OkHttpClient = client.newBuilder()
        .readTimeout(45, TimeUnit.SECONDS)
        .build()

    private val nominatimMutex = Mutex()
    private var lastNominatimRequestAt = 0L

    private fun errorMessage(status: Int, body: String, signedIn: Boolean = false): String {
        val parsed = try {
            JSONObject(body)
        } catch (_: Exception) {
            null
        }
        val nested = parsed?.optJSONObject("error")
        val rawMessage = nested?.optString("message")?.takeIf { it.isNotBlank() }
            ?: parsed?.optString("error_description")?.takeIf { it.isNotBlank() }
            ?: parsed?.optString("msg")?.takeIf { it.isNotBlank() }
            ?: parsed?.optString("message")?.takeIf { it.isNotBlank() }
            ?: parsed?.optString("error")?.takeIf { it.isNotBlank() }
            ?: body.take(180)
        val code = nested?.optString("code")?.takeIf { it.isNotBlank() }
            ?: parsed?.optString("error_code")?.takeIf { it.isNotBlank() }
        return friendlyAuthError(code, rawMessage) ?: Strings.tr(
            when {
                status == 401 && signedIn -> "Tu sesión caducó. Vuelve a iniciar sesión."
                status == 401 -> "Correo o contraseña incorrectos."
                status == 429 -> "Demasiados intentos. Espera un momento."
                status >= 500 -> "El servidor no está disponible. Inténtalo de nuevo."
                else -> "No pudimos completar la operación."
            },
        )
    }

    fun friendlyAuthError(code: String?, raw: String): String? {
        val c = code.orEmpty().lowercase()
        val m = raw.lowercase()
        val result = when {
            c == "invalid_credentials" || m.contains("invalid login credentials") -> "Correo o contraseña incorrectos."
            c == "email_not_confirmed" || m.contains("email not confirmed") -> "Confirma tu correo antes de entrar."
            c == "user_already_exists" || c == "email_exists" || m.contains("already registered") || m.contains("already exists") -> "Ya existe una cuenta con ese correo."
            c == "weak_password" || m.contains("password should be") || m.contains("weak password") -> "La contraseña es demasiado débil. Usa al menos 10 caracteres con mayúscula y número."
            c == "legal_required" || m.contains("términos") || m.contains("legal") -> "Debes aceptar los términos y la privacidad para crear la cuenta."
            c == "rate_limit" || c == "over_request_rate_limit" || m.contains("rate limit") -> "Demasiados intentos. Espera un momento."
            c == "mfa_verification_failed" || c == "mfa_verification_rejected" || m.contains("invalid totp") || m.contains("invalid code") -> "Código incorrecto. Inténtalo de nuevo."
            c == "mfa_challenge_expired" -> "El código expiró. Solicita uno nuevo."
            c == "mfa_recovery_codes_locked" -> "Demasiados intentos fallidos. Espera unos minutos."
            c == "mfa_factor_not_found" -> "No encontramos ese método de seguridad."
            c == "mfa_verified_factor_exists" || c == "mfa_factor_name_conflict" -> "Ya tienes ese método de seguridad activo."
            c == "mfa_recovery_codes_sole_factor" -> "No puedes quitar el único método de verificación."
            c == "insufficient_aal" -> "Necesitas verificar tu código de seguridad."
            c == "mfa_totp_enroll_not_enabled" || c == "mfa_totp_verify_not_enabled" || c == "mfa_recovery_codes_enroll_not_enabled" || c == "mfa_recovery_codes_verify_not_enabled" -> "La verificación en dos pasos no está habilitada en el servidor."
            c == "reauthentication_needed" || c == "reauth_nonce_missing" -> "Vuelve a verificar tu código de seguridad."
            else -> null
        }
        return result?.let { Strings.tr(it) }
    }

    private fun supabaseHeaders(token: String? = null): okhttp3.Headers {
        val bearer = token?.takeIf { it.isNotBlank() } ?: AppConfig.SUPABASE_ANON_KEY
        return okhttp3.Headers.Builder()
            .add("apikey", AppConfig.SUPABASE_ANON_KEY)
            .add("Authorization", "Bearer $bearer")
            .add("Accept", "application/json")
            .add("Accept-Language", AppLocale.languageTag())
            .build()
    }

    private suspend fun execute(
        request: Request,
        client: OkHttpClient = this.client,
    ): String = withContext(Dispatchers.IO) {
        try {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    throw ApiException(
                        errorMessage(response.code, body, signedIn = userToken(request) != null),
                        status = response.code,
                    )
                }
                body
            }
        } catch (e: ApiException) {
            throw e
        } catch (e: IOException) {
            throw ApiException(Strings.tr("Sin conexión con el servidor. Revisa tu internet."), "network")
        }
    }

    private suspend fun rest(
        method: String,
        pathAndQuery: String,
        token: String?,
        body: JSONObject? = null,
        prefer: String? = null,
    ): String {
        val url = "${AppConfig.SUPABASE_URL}/rest/v1$pathAndQuery"
        val builder = Request.Builder().url(url).headers(supabaseHeaders(token))
        if (prefer != null) builder.header("Prefer", prefer)
        val requestBody: RequestBody? = when {
            body != null -> body.toString().toRequestBody(JSON_MEDIA)
            method == "POST" || method == "PATCH" || method == "PUT" -> "".toRequestBody(JSON_MEDIA)
            else -> null
        }
        builder.method(method, requestBody)
        return execute(builder.build())
    }

    suspend fun signIn(email: String, password: String): UserSession {
        val body = JSONObject().put("email", email).put("password", password)
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/auth/v1/token?grant_type=password")
            .headers(okhttp3.Headers.Builder().add("apikey", AppConfig.SUPABASE_ANON_KEY).add("Content-Type", "application/json").add("Accept-Language", AppLocale.languageTag()).build())
            .post(body.toString().toRequestBody(JSON_MEDIA))
            .build()
        val response = JSONObject(execute(request))
        val user = response.optJSONObject("user")
        val session = UserSession(
            accessToken = response.getString("access_token"),
            refreshToken = response.optStringOrNull("refresh_token"),
            userId = user?.optString("id") ?: "",
            email = user?.optString("email")?.takeIf { it.isNotBlank() } ?: email,
        )
        if (session.userId.isBlank()) throw ApiException(Strings.tr("La respuesta de acceso no incluyó el usuario."))
        return session
    }

    /** Renueva la sesión sin pasar por el interceptor. Solo la llama [SessionManager]. */
    private fun refreshBlocking(session: UserSession): RefreshResult {
        val refresh = session.refreshToken ?: return RefreshResult.Rejected
        val body = JSONObject().put("refresh_token", refresh)
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token")
            .headers(okhttp3.Headers.Builder().add("apikey", AppConfig.SUPABASE_ANON_KEY).add("Content-Type", "application/json").add("Accept-Language", AppLocale.languageTag()).build())
            .post(body.toString().toRequestBody(JSON_MEDIA))
            .build()
        return try {
            authClient.newCall(request).execute().use { response ->
                if (response.code in listOf(400, 401, 403)) return RefreshResult.Rejected
                if (!response.isSuccessful) return RefreshResult.Unavailable
                val json = JSONObject(response.body?.string().orEmpty())
                val user = json.optJSONObject("user")
                RefreshResult.Renewed(
                    UserSession(
                        accessToken = json.getString("access_token"),
                        refreshToken = json.optStringOrNull("refresh_token") ?: refresh,
                        userId = user?.optString("id")?.takeIf { it.isNotBlank() } ?: session.userId,
                        email = user?.optString("email")?.takeIf { it.isNotBlank() } ?: session.email,
                    ),
                )
            }
        } catch (_: Exception) {
            RefreshResult.Unavailable
        }
    }

    suspend fun signUp(email: String, password: String, acceptedLegal: Boolean): AuthResult {
        val body = JSONObject()
            .put("email", email.trim())
            .put("password", password)
            .put("locale", AppLocale.languageTag())
            .put("accepted_legal", acceptedLegal)
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/functions/v1/register")
            .headers(supabaseHeaders())
            .header("Content-Type", "application/json")
            .post(body.toString().toRequestBody(JSON_MEDIA))
            .build()
        val json = JSONObject(execute(request))
        if (json.has("error") && !json.isNull("error")) {
            val err = json.optJSONObject("error")
            val message = err?.optString("message")?.takeIf { it.isNotBlank() }
                ?: Strings.tr("No pudimos crear la cuenta. Inténtalo de nuevo.")
            val code = err?.optString("code")
            throw ApiException(friendlyAuthError(code, message) ?: Strings.tr(message), code)
        }
        val sessionJson = json.optJSONObject("session")
        val userJson = json.optJSONObject("user")
        if (sessionJson == null) {
            return AuthResult(session = null, needsVerification = true)
        }
        val session = UserSession(
            accessToken = sessionJson.getString("access_token"),
            refreshToken = sessionJson.optStringOrNull("refresh_token"),
            userId = userJson?.optString("id")?.takeIf { it.isNotBlank() } ?: "",
            email = userJson?.optString("email")?.takeIf { it.isNotBlank() } ?: email.trim(),
        )
        if (session.userId.isBlank()) {
            return AuthResult(session = null, needsVerification = true)
        }
        return AuthResult(session = session)
    }

    suspend fun signOutRemote(session: UserSession) {
        try {
            val request = Request.Builder()
                .url("${AppConfig.SUPABASE_URL}/auth/v1/logout?scope=local")
                .headers(supabaseHeaders(session.accessToken))
                .post("".toRequestBody(JSON_MEDIA))
                .build()
            execute(request)
        } catch (_: Exception) {
            // El cierre local siempre debe funcionar.
        }
    }

    suspend fun resendVerification(email: String) {
        val body = JSONObject().put("type", "signup").put("email", email)
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/auth/v1/resend")
            .headers(okhttp3.Headers.Builder().add("apikey", AppConfig.SUPABASE_ANON_KEY).add("Content-Type", "application/json").add("Accept-Language", AppLocale.languageTag()).build())
            .post(body.toString().toRequestBody(JSON_MEDIA))
            .build()
        execute(request)
    }

    suspend fun resetPassword(email: String) {
        val body = JSONObject()
            .put("email", email)
            .put("redirect_to", "${AppConfig.PUBLIC_URL}/reset-password")
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/auth/v1/recover")
            .headers(okhttp3.Headers.Builder().add("apikey", AppConfig.SUPABASE_ANON_KEY).add("Content-Type", "application/json").add("Accept-Language", AppLocale.languageTag()).build())
            .post(body.toString().toRequestBody(JSON_MEDIA))
            .build()
        execute(request)
    }

    suspend fun fetchProfile(token: String, userId: String): Profile? {
        val body = rest("GET", "/profiles?id=eq.$userId&select=id,display_name,username,avatar_url,onboarded_at,role", token)
        val array = JSONArray(body)
        if (array.length() == 0) return null
        val item = array.getJSONObject(0)
        return Profile(
            displayName = item.optStringOrNull("display_name"),
            username = item.optStringOrNull("username"),
            avatarUrl = item.optStringOrNull("avatar_url"),
            onboardedAt = item.optStringOrNull("onboarded_at"),
            role = item.optStringOrNull("role"),
        )
    }

    suspend fun markOnboarded(token: String, userId: String) {
        val body = JSONObject().put("onboarded_at", Instant.now().toString())
        rest("PATCH", "/profiles?id=eq.$userId", token, body, prefer = "return=minimal")
    }

    suspend fun fetchCategories(token: String?): List<PoiCategory> {
        val body = rest(
            "GET",
            "/poi_categories?select=id,slug,name_es,name_en,icon,sort_order,osm_tags,user_id,image_path&user_id=is.null&order=sort_order.asc",
            token,
        )
        val array = JSONArray(body)
        val result = ArrayList<PoiCategory>(array.length())
        for (i in 0 until array.length()) {
            val item = array.optJSONObject(i) ?: continue
            result.add(parseCategory(item))
        }
        return result
    }

    suspend fun fetchPersonalPlaceMarkers(token: String, userId: String): List<PoiCategory> {
        val body = rest(
            "GET",
            "/poi_categories?select=id,slug,name_es,name_en,icon,sort_order,osm_tags,user_id,image_path&user_id=eq.${Uri.encode(userId)}&order=created_at.asc",
            token,
        )
        val array = JSONArray(body)
        val result = ArrayList<PoiCategory>(array.length())
        for (i in 0 until array.length()) {
            val item = array.optJSONObject(i) ?: continue
            result.add(parseCategory(item))
        }
        return result
    }

    private fun parseCategory(item: JSONObject): PoiCategory {
        val tags = mutableMapOf<String, List<String>>()
        val osm = item.optJSONObject("osm_tags")
        if (osm != null) {
            for (key in osm.keys()) {
                val arr = osm.optJSONArray(key) ?: continue
                val values = ArrayList<String>()
                for (j in 0 until arr.length()) values.add(arr.optString(j))
                if (values.isNotEmpty()) tags[key] = values
            }
        }
        return PoiCategory(
            id = item.optString("id"),
            slug = item.optString("slug"),
            nameEs = item.optString("name_es"),
            nameEn = item.optString("name_en"),
            icon = item.optString("icon"),
            osmTags = tags,
            active = item.optBoolean("is_active", true),
            userId = item.optStringOrNull("user_id"),
            imagePath = item.optStringOrNull("image_path"),
        )
    }

    suspend fun createPlaceMarker(
        token: String,
        userId: String,
        id: String,
        name: String,
        icon: String,
        imagePath: String?,
    ) {
        val body = JSONObject()
            .put("id", id)
            .put("user_id", userId)
            .put("slug", "personal-$id")
            .put("name_es", name.trim())
            .put("name_en", name.trim())
            .put("icon", icon)
            .put("sort_order", 0)
            .put("is_active", true)
            .put("osm_tags", JSONObject())
            .put("image_path", imagePath ?: JSONObject.NULL)
        rest("POST", "/poi_categories", token, body, prefer = "return=minimal")
    }

    suspend fun updatePlaceMarker(
        token: String,
        userId: String,
        id: String,
        name: String,
        icon: String,
        imagePath: String?,
    ) {
        val body = JSONObject()
            .put("name_es", name.trim())
            .put("name_en", name.trim())
            .put("icon", icon)
            .put("image_path", imagePath ?: JSONObject.NULL)
        rest(
            "PATCH",
            "/poi_categories?id=eq.${Uri.encode(id)}&user_id=eq.${Uri.encode(userId)}",
            token,
            body,
            prefer = "return=minimal",
        )
    }

    suspend fun deletePlaceMarker(token: String, userId: String, id: String) {
        rest(
            "DELETE",
            "/poi_categories?id=eq.${Uri.encode(id)}&user_id=eq.${Uri.encode(userId)}",
            token,
            prefer = "return=minimal",
        )
    }

    suspend fun fetchSavedPlaces(token: String, userId: String): List<SavedPlace> {
        val query = "/saved_places?select=id,name,description,category_id,latitude,longitude,address,is_favorite,photos(object_path,deleted_at),category:poi_categories(slug,name_es,name_en,icon,image_path)&user_id=eq.$userId&order=is_favorite.desc,updated_at.desc"
        val array = JSONArray(rest("GET", query, token))
        val result = ArrayList<SavedPlace>()
        for (i in 0 until array.length()) {
            val item = array.getJSONObject(i)
            val photos = item.optJSONArray("photos")
            val paths = ArrayList<String>()
            if (photos != null) {
                for (j in 0 until photos.length()) {
                    val photo = photos.optJSONObject(j) ?: continue
                    if (photo.optStringOrNull("deleted_at") == null) {
                        photo.optStringOrNull("object_path")?.let { paths.add(it) }
                    }
                }
            }
            val category = item.optJSONObject("category")
            result.add(
                SavedPlace(
                    id = item.getString("id"),
                    name = item.optString("name"),
                    description = item.optStringOrNull("description"),
                    categoryId = item.optStringOrNull("category_id"),
                    categoryName = category?.optStringOrNull("name_es"),
                    categoryNameEn = category?.optStringOrNull("name_en"),
                    latitude = item.optDouble("latitude"),
                    longitude = item.optDouble("longitude"),
                    address = item.optStringOrNull("address"),
                    isFavorite = item.optBoolean("is_favorite", false),
                    photoPaths = paths,
                    categorySlug = category?.optStringOrNull("slug"),
                    categoryIcon = category?.optStringOrNull("icon"),
                    categoryImagePath = category?.optStringOrNull("image_path"),
                ),
            )
        }
        return result
    }

    suspend fun upsertPlace(
        token: String,
        userId: String,
        id: String,
        name: String,
        description: String?,
        categoryId: String?,
        latitude: Double,
        longitude: Double,
        address: String?,
        isFavorite: Boolean,
    ) {
        val validUuid = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
        val safeCategoryId = categoryId?.takeIf { validUuid.matches(it) }
        val body = JSONObject()
            .put("id", id)
            .put("user_id", userId)
            .put("name", name.trim())
            .put("description", description?.trim()?.takeIf { it.isNotEmpty() } ?: JSONObject.NULL)
            .put("category_id", safeCategoryId ?: JSONObject.NULL)
            .put("latitude", latitude)
            .put("longitude", longitude)
            .put("address", address?.trim()?.takeIf { it.isNotEmpty() } ?: JSONObject.NULL)
            .put("is_favorite", isFavorite)
        rest("POST", "/saved_places?on_conflict=id", token, body, prefer = "resolution=merge-duplicates,return=minimal")
    }

    suspend fun deletePlace(token: String, id: String) {
        rest("DELETE", "/saved_places?id=eq.$id", token, prefer = "return=minimal")
    }

    suspend fun setPlaceFavorite(token: String, id: String, favorite: Boolean) {
        val body = JSONObject().put("is_favorite", favorite)
        rest("PATCH", "/saved_places?id=eq.$id", token, body, prefer = "return=minimal")
    }

    suspend fun insertPhotoMetadata(
        token: String,
        userId: String,
        placeId: String,
        path: String,
        sizeBytes: Int,
    ) {
        val body = JSONObject()
            .put("user_id", userId)
            .put("place_id", placeId)
            .put("bucket_name", AppConfig.PHOTO_BUCKET)
            .put("object_path", path)
            .put("mime_type", "image/jpeg")
            .put("size_bytes", sizeBytes)
            .put("status", "pending")
            .put("visibility", "private")
        rest("POST", "/photos", token, body, prefer = "return=minimal")
    }

    suspend fun uploadPhotoBytes(token: String, path: String, bytes: ByteArray) {
        val encodedPath = path.split("/").joinToString("/") { Uri.encode(it) }
        val url = "${AppConfig.SUPABASE_URL}/storage/v1/object/${AppConfig.PHOTO_BUCKET}/$encodedPath"
        val request = Request.Builder()
            .url(url)
            .headers(supabaseHeaders(token))
            .header("Content-Type", "image/jpeg")
            .header("x-upsert", "true")
            .post(bytes.toRequestBody("image/jpeg".toMediaType()))
            .build()
        execute(request)
    }

    suspend fun signedPhotoUrl(token: String, path: String): String? =
        signedStorageUrl(token, AppConfig.PHOTO_BUCKET, path)

    private suspend fun signedStorageUrl(token: String, bucket: String, path: String): String? {
        val encodedPath = path.split("/").joinToString("/") { Uri.encode(it) }
        val url = "${AppConfig.SUPABASE_URL}/storage/v1/object/sign/$bucket/$encodedPath"
        val request = Request.Builder()
            .url(url)
            .headers(supabaseHeaders(token))
            .header("Content-Type", "application/json")
            .post(JSONObject().put("expiresIn", 3600).toString().toRequestBody(JSON_MEDIA))
            .build()
        return try {
            val json = JSONObject(execute(request))
            val signed = json.optString("signedURL").ifBlank { json.optString("signedUrl") }
            if (signed.isBlank()) null
            else if (signed.startsWith("http")) signed
            else {
                val base = AppConfig.SUPABASE_URL.removeSuffix("/")
                if (signed.startsWith("/storage/v1")) base + signed
                else "$base/storage/v1$signed"
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun fetchNotifications(token: String, userId: String): List<AppNotification> {
        val query = "/notifications?select=*&user_id=eq.$userId&order=created_at.desc&limit=100"
        val array = JSONArray(rest("GET", query, token))
        val now = Instant.now().toString()
        val result = ArrayList<AppNotification>()
        for (i in 0 until array.length()) {
            val item = array.getJSONObject(i)
            val expires = item.optStringOrNull("expires_at")
            if (expires != null && expires < now) continue
            val data = item.optJSONObject("data")
            val code = data?.optInt("version_code", 0)?.takeIf { it > 0 }
            result.add(
                AppNotification(
                    id = item.getString("id"),
                    type = item.optString("type"),
                    title = item.optStringOrNull("title_es") ?: item.optString("title_en").orEmpty(),
                    body = item.optStringOrNull("body_es") ?: item.optString("body_en").orEmpty(),
                    linkUrl = item.optStringOrNull("link_url"),
                    readAt = item.optStringOrNull("read_at"),
                    createdAt = item.optString("created_at"),
                    titleEs = item.optStringOrNull("title_es"),
                    titleEn = item.optStringOrNull("title_en"),
                    bodyEs = item.optStringOrNull("body_es"),
                    bodyEn = item.optStringOrNull("body_en"),
                    action = data?.optStringOrNull("action"),
                    platform = data?.optStringOrNull("platform"),
                    versionCode = code,
                    version = data?.optStringOrNull("version"),
                ),
            )
        }
        return result
    }

    suspend fun markNotificationRead(token: String, id: String) {
        val body = JSONObject().put("read_at", Instant.now().toString())
        rest("PATCH", "/notifications?id=eq.$id", token, body, prefer = "return=minimal")
    }

    suspend fun markAllNotificationsRead(token: String, userId: String) {
        val body = JSONObject().put("read_at", Instant.now().toString())
        rest("PATCH", "/notifications?user_id=eq.$userId&read_at=is.null", token, body, prefer = "return=minimal")
    }

    // ── Soporte ─────────────────────────────────────────────────────────────

    suspend fun fetchSupportInbox(token: String, team: Boolean): List<SupportConversation> {
        val array = JSONArray(rest("POST", "/rpc/support_inbox", token, JSONObject().put("p_team", team)))
        return List(array.length()) { i ->
            val item = array.getJSONObject(i)
            SupportConversation(
                id = item.getString("id"),
                number = item.optLong("ticket_number"),
                subject = item.optString("subject"),
                status = item.optString("status"),
                person = item.optStringOrNull("person"),
                lastBody = item.optStringOrNull("last_body"),
                lastFromTeam = item.optBoolean("last_from_team"),
                lastAt = item.optString("last_at"),
                unread = item.optBoolean("unread"),
                attachmentPath = item.optStringOrNull("attachment_path"),
                attachmentName = item.optStringOrNull("attachment_name"),
            )
        }
    }

    suspend fun fetchSupportMessages(token: String, ticketId: String): List<SupportMessage> {
        val query = "/support_messages?select=id,from_team,body,created_at" +
            "&ticket_id=eq.$ticketId&order=created_at.desc&limit=500"
        val array = JSONArray(rest("GET", query, token))
        return List(array.length()) { i ->
            val item = array.getJSONObject(i)
            SupportMessage(
                id = item.getString("id"),
                fromTeam = item.optBoolean("from_team"),
                body = item.optString("body"),
                createdAt = item.optString("created_at"),
            )
        }.asReversed()
    }

    suspend fun sendSupportMessage(token: String, ticketId: String, text: String) {
        rest("POST", "/rpc/support_send_message", token, JSONObject().put("p_ticket_id", ticketId).put("p_body", text))
    }

    suspend fun markSupportRead(token: String, ticketId: String) {
        rest("POST", "/rpc/support_mark_read", token, JSONObject().put("p_ticket_id", ticketId))
    }

    suspend fun createSupportConversation(token: String, subject: String, text: String): String {
        val body = JSONObject().put("p_subject", subject).put("p_message", text).put("p_category", "other")
        return JSONObject(rest("POST", "/rpc/support_create_ticket", token, body)).getString("id")
    }

    suspend fun signedSupportUrl(token: String, path: String): String? =
        signedStorageUrl(token, "_support", path)

    private suspend fun throttleNominatim() {
        nominatimMutex.withLock {
            val wait = 1000L - (System.currentTimeMillis() - lastNominatimRequestAt)
            if (wait > 0) delay(wait)
            lastNominatimRequestAt = System.currentTimeMillis()
        }
    }

    private suspend fun nominatimGet(url: okhttp3.HttpUrl): String = withContext(Dispatchers.IO) {
        throttleNominatim()
        val request = Request.Builder()
            .url(url)
            .header("User-Agent", "NortiaAndroid/${AppConfig.APP_VERSION_NAME} (+${AppConfig.PUBLIC_URL})")
            .header("Accept", "application/json")
            .header("Accept-Language", AppLocale.languageTag())
            .build()
        try {
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) throw ApiException(Strings.tr("No se pudo consultar la búsqueda."))
                response.body?.string().orEmpty()
            }
        } catch (e: ApiException) {
            throw e
        } catch (e: IOException) {
            throw ApiException(Strings.tr("No pudimos conectar con la búsqueda."), "network")
        }
    }

    suspend fun searchPlaces(query: String, viewbox: BBox? = null): List<GeocodeResult> {
        val text = query.trim()
        if (text.length < 3) return emptyList()
        val base = "${AppConfig.NOMINATIM_URL}/search".toHttpUrlOrNull() ?: return emptyList()
        val builder = base.newBuilder()
            .addQueryParameter("format", "jsonv2")
            .addQueryParameter("q", text)
            .addQueryParameter("addressdetails", "1")
            .addQueryParameter("limit", "5")
            .addQueryParameter("accept-language", AppLocale.languageTag())
            .addQueryParameter("bounded", "0")
        if (viewbox != null) {
            builder.addQueryParameter("viewbox", "${viewbox.west},${viewbox.north},${viewbox.east},${viewbox.south}")
        }
        val array = JSONArray(nominatimGet(builder.build()))
        val results = ArrayList<GeocodeResult>()
        for (i in 0 until array.length()) {
            val item = array.optJSONObject(i) ?: continue
            val lat = item.optString("lat").toDoubleOrNull() ?: continue
            val lng = item.optString("lon").toDoubleOrNull() ?: continue
            val label = item.optStringOrNull("name")
                ?: item.optString("display_name").substringBefore(",").trim().ifBlank { text }
            val detail = addressDetail(item.optJSONObject("address"))
                ?: item.optString("display_name").split(",").drop(1).joinToString(",").trim().ifBlank { null }
            results.add(
                GeocodeResult(
                    id = item.optString("place_id", "${i}-$lat-$lng"),
                    label = label,
                    detail = detail,
                    lat = lat,
                    lng = lng,
                    type = item.optStringOrNull("type"),
                ),
            )
        }
        return results
    }

    private fun addressDetail(address: JSONObject?): String? {
        if (address == null) return null
        val parts = listOf("city", "town", "village", "municipality", "state", "country")
            .mapNotNull { address.optStringOrNull(it) }
            .distinct()
        return parts.joinToString(", ").ifBlank { null }
    }

    suspend fun reverseArea(lat: Double, lng: Double): PlaceArea? {
        val base = "${AppConfig.NOMINATIM_URL}/reverse".toHttpUrlOrNull() ?: return null
        val url = base.newBuilder()
            .addQueryParameter("format", "jsonv2")
            .addQueryParameter("lat", lat.toString())
            .addQueryParameter("lon", lng.toString())
            .addQueryParameter("addressdetails", "1")
            .addQueryParameter("accept-language", AppLocale.languageTag())
            .build()
        return try {
            val item = JSONObject(nominatimGet(url))
            val address = item.optJSONObject("address") ?: return null
            val city = listOf("city", "town", "village", "hamlet", "municipality")
                .firstNotNullOfOrNull { key -> address.optStringOrNull(key) }
            val state = listOf("state", "region", "province", "county")
                .firstNotNullOfOrNull { key -> address.optStringOrNull(key) }
            when {
                city != null -> PlaceArea(city, state)
                state != null -> PlaceArea(state)
                else -> null
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun reverseAddress(lat: Double, lng: Double): String? {
        val base = "${AppConfig.NOMINATIM_URL}/reverse".toHttpUrlOrNull() ?: return null
        val url = base.newBuilder()
            .addQueryParameter("format", "jsonv2")
            .addQueryParameter("lat", lat.toString())
            .addQueryParameter("lon", lng.toString())
            .addQueryParameter("addressdetails", "1")
            .addQueryParameter("accept-language", AppLocale.languageTag())
            .build()
        return try {
            val item = JSONObject(nominatimGet(url))
            val address = item.optJSONObject("address")
            val parts = listOf("road", "house_number", "city", "town", "village", "state")
                .mapNotNull { address?.optStringOrNull(it) }
                .distinct()
            parts.joinToString(" ").ifBlank { item.optStringOrNull("display_name") }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun fetchPois(bbox: BBox, categories: List<PoiCategory>, limit: Int = 80): List<Poi> {
        val clauses = ArrayList<String>()
        val tagToSlug = HashMap<String, String>()
        for (category in categories) {
            for ((key, values) in category.osmTags) {
                for (value in values) {
                    val safeKey = key.replace("\"", "")
                    val safeValue = value.replace("\"", "")
                    clauses.add("nwr[\"$safeKey\"=\"$safeValue\"](${bbox.south},${bbox.west},${bbox.north},${bbox.east});")
                    tagToSlug["$key=$value"] = category.slug
                }
            }
        }
        if (clauses.isEmpty()) return emptyList()
        val query = "[out:json][timeout:20];\n(\n${clauses.joinToString("\n")}\n);\nout center tags $limit;"
        val form = FormBody.Builder().add("data", query).build()
        val endpoints = listOf(AppConfig.OVERPASS_ENDPOINT, AppConfig.OVERPASS_FALLBACK)
        var lastError: Exception? = null
        for (endpoint in endpoints) {
            try {
                val request = Request.Builder()
                    .url(endpoint)
                    .header("User-Agent", "NortiaAndroid/${AppConfig.APP_VERSION_NAME}")
                    .post(form)
                    .build()
                val body = execute(request)
                val elements = JSONObject(body).optJSONArray("elements") ?: JSONArray()
                val pois = ArrayList<Poi>()
                val seen = HashSet<String>()
                for (i in 0 until elements.length()) {
                    val el = elements.optJSONObject(i) ?: continue
                    val id = "${el.optString("type")}/${el.optLong("id")}"
                    if (!seen.add(id)) continue
                    val center = el.optJSONObject("center")
                    val lat = if (el.has("lat")) el.optDouble("lat") else center?.optDouble("lat", Double.NaN) ?: Double.NaN
                    val lng = if (el.has("lon")) el.optDouble("lon") else center?.optDouble("lon", Double.NaN) ?: Double.NaN
                    if (!lat.isFinite() || !lng.isFinite()) continue
                    val tags = el.optJSONObject("tags") ?: continue
                    var slug: String? = null
                    for (key in tags.keys()) {
                        slug = tagToSlug["$key=${tags.optString(key)}"]
                        if (slug != null) break
                    }
                    if (slug == null) continue
                    val name = tags.optStringOrNull("name") ?: tags.optStringOrNull("brand") ?: Strings.tr("Lugar")
                    val addressParts = listOf("addr:street", "addr:housenumber", "addr:city")
                        .mapNotNull { key -> tags.optStringOrNull(key) }
                    val address = if (addressParts.isEmpty()) {
                        tags.optStringOrNull("addr:full") ?: tags.optStringOrNull("operator")
                    } else {
                        addressParts.joinToString(" ")
                    }
                    pois.add(Poi(id = id, name = name, lat = lat, lng = lng, category = slug, address = address))
                    if (pois.size >= limit) break
                }
                return pois
            } catch (e: Exception) {
                lastError = e
            }
        }
        throw ApiException(Strings.tr("No pudimos cargar los lugares cercanos."), lastError?.message)
    }

    private fun isoLocalDateTime(): String {
        return ZonedDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm"))
    }

    private fun valhallaProfile(mode: String): String = when (mode) {
        "walk" -> "pedestrian"
        "bike", "ebike" -> "bicycle"
        "truck" -> "truck"
        else -> "auto"
    }

    private suspend fun requestRemoteRoute(bodyText: String): String = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("${AppConfig.VALHALLA_URL}/route")
            .header("Content-Type", "application/json")
            .post(bodyText.toRequestBody(JSON_MEDIA))
            .build()
        try {
            routeClient.newCall(request).execute().use { response ->
                val text = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val details = try {
                        JSONObject(text).optString("error")
                    } catch (_: Exception) {
                        ""
                    }
                    val lower = details.lowercase() + " " + text.lowercase()
                    if (lower.contains("unconnected") || lower.contains("no path") || lower.contains("no route") || lower.contains("no suitable edges")) {
                        throw ApiException(Strings.tr("No encontramos una ruta entre esos puntos. Prueba en otra zona."), "route_no_route")
                    }
                    if (response.code >= 500) {
                        throw ApiException(Strings.tr("El motor de rutas no está disponible."), "route_server_unavailable")
                    }
                    throw ApiException(Strings.tr("No pudimos calcular la ruta."), "route_bad_request")
                }
                text
            }
        } catch (e: ApiException) {
            throw e
        } catch (e: IOException) {
            throw ApiException(Strings.tr("No pudimos conectar con el motor de rutas."), "route_network_error")
        }
    }

    /** Ruta principal y, si no hay paradas, hasta [alternates] alternativas. */
    suspend fun routes(
        origin: GeoPoint,
        destination: GeoPoint,
        mode: String,
        destinationLabel: String,
        truckHeightM: Double? = null,
        truckWeightT: Double? = null,
        truckWidthM: Double? = null,
        truckLengthM: Double? = null,
        via: List<GeoPoint> = emptyList(),
        avoid: RouteAvoid = RouteAvoid(),
        alternates: Int = 0,
    ): List<RoutePlan> {
        val profile = valhallaProfile(mode)
        val allStops = listOf(origin) + via + listOf(destination)
        val locations = JSONArray()
        for (point in allStops) {
            locations.put(JSONObject().put("lat", point.lat).put("lon", point.lng))
        }
        val body = JSONObject()
        body.put("locations", locations)
        body.put("costing", profile)
        body.put(
            "directions_options",
            JSONObject().put("units", "kilometers").put("language", AppLocale.valhallaLanguage()).put("turn_lanes", true),
        )
        val costingOptions = JSONObject()
        if (mode == "ebike") {
            costingOptions.put("bicycle", JSONObject().put("use_hills", 0))
        }
        if (mode == "truck") {
            val truck = JSONObject()
            truckHeightM?.takeIf { it > 0 }?.let { truck.put("height", it) }
            truckWeightT?.takeIf { it > 0 }?.let { truck.put("weight", it) }
            truckWidthM?.takeIf { it > 0 }?.let { truck.put("width", it) }
            truckLengthM?.takeIf { it > 0 }?.let { truck.put("length", it) }
            if (truck.length() > 0) costingOptions.put("truck", truck)
        }
        if (mode == "car" || mode == "truck") {
            val options = costingOptions.optJSONObject(profile) ?: JSONObject()
            if (avoid.tolls) options.put("use_tolls", 0)
            if (avoid.highways) options.put("use_highways", 0)
            if (avoid.ferries) options.put("use_ferry", 0)
            if (options.length() > 0) costingOptions.put(profile, options)
        }
        // Valhalla solo da alternativas entre dos puntos.
        if (alternates > 0 && via.isEmpty()) body.put("alternates", alternates)
        if (costingOptions.length() > 0) body.put("costing_options", costingOptions)
        body.put("date_time", JSONObject().put("type", 1).put("value", isoLocalDateTime()))

        val bodyText = body.toString()
        val hasNetwork = RoutePacksManager.hasNetwork()
        val localPack = RoutePacksManager.coveredPack(origin, destination)?.takeIf { pack ->
            allStops.all { point -> pack.bbox.contains(point.lat, point.lng) }
        }
        if (localPack == null && !hasNetwork) {
            throw ApiException(Strings.tr("Sin conexión. Esta zona no está descargada; descarga su paquete en Rutas sin conexión."))
        }

        // En línea se prioriza el servidor para usar siempre el grafo más reciente.
        // El paquete local queda como respaldo sin conexión o si el servidor no responde.
        var responseText: String? = null
        var onlineError: ApiException? = null
        if (hasNetwork) {
            try {
                responseText = requestRemoteRoute(bodyText)
            } catch (e: ApiException) {
                onlineError = e
                val canFallback = e.code == "route_server_unavailable" || e.code == "route_network_error"
                if (localPack == null || !canFallback) throw e
            }
        }

        if (responseText == null) {
            val pack = localPack
                ?: throw onlineError
                    ?: ApiException(Strings.tr("No pudimos conectar con el motor de rutas."))
            try {
                responseText = withContext(Dispatchers.IO) {
                    RoutePacksManager.routeLocal(pack, bodyText)
                }
            } catch (e: LocalRoutingException) {
                if (e.noRoute) {
                    throw onlineError
                        ?: ApiException(Strings.tr("No encontramos una ruta entre esos puntos. Prueba en otra zona."))
                }
                throw onlineError
                    ?: ApiException(Strings.tr("No pudimos conectar con el motor de rutas."))
            }
        }
        val rawResponse = responseText
            ?: throw ApiException(Strings.tr("El motor de rutas devolvió una respuesta vacía."))
        val response = JSONObject(rawResponse)
        val trip = response.optJSONObject("trip")
            ?: throw ApiException(Strings.tr("El motor de rutas devolvió una respuesta vacía."))
        val main = parseTrip(trip, mode, destination, destinationLabel, via, avoid)
        val others = response.optJSONArray("alternates") ?: JSONArray()
        return listOf(main) + (0 until others.length()).mapNotNull { index ->
            val alternate = others.optJSONObject(index)?.optJSONObject("trip") ?: return@mapNotNull null
            // Una alternativa defectuosa no debe tirar la ruta principal.
            runCatching { parseTrip(alternate, mode, destination, destinationLabel, via, avoid) }.getOrNull()
        }
    }

    private fun parseTrip(
        trip: JSONObject,
        mode: String,
        destination: GeoPoint,
        destinationLabel: String,
        via: List<GeoPoint>,
        avoid: RouteAvoid,
    ): RoutePlan {
        val legs = trip.optJSONArray("legs") ?: JSONArray()
        val coordinates = ArrayList<GeoPoint>()
        val maneuvers = ArrayList<RouteManeuver>()
        val legShapes = ArrayList<RouteLegShape>()
        var totalMeters = 0.0
        var legStartIndex = 0
        for (legIndex in 0 until legs.length()) {
            val leg = legs.optJSONObject(legIndex) ?: continue
            val shape = leg.optString("shape")
            val decoded = decodeValhallaShape(shape)
            if (decoded.isEmpty()) continue
            val previousCoord = coordinates.lastOrNull()
            val first = decoded.first()
            val skipFirst = previousCoord != null &&
                kotlin.math.abs(previousCoord.lat - first.lat) < 1e-7 &&
                kotlin.math.abs(previousCoord.lng - first.lng) < 1e-7
            val legIndexBase = coordinates.size - if (skipFirst) 1 else 0
            coordinates.addAll(if (skipFirst) decoded.drop(1) else decoded)
            val legEndIndex = coordinates.size - 1
            legShapes.add(RouteLegShape(shape, legIndexBase))
            val legManeuvers = leg.optJSONArray("maneuvers") ?: JSONArray()
            for (mIndex in 0 until legManeuvers.length()) {
                val maneuver = legManeuvers.optJSONObject(mIndex) ?: continue
                val instruction = maneuver.optString("instruction").trim()
                val beginIndex = (legIndexBase + maneuver.optInt("begin_shape_index", 0)).coerceIn(0, legEndIndex)
                val endIndex = (legIndexBase + maneuver.optInt("end_shape_index", maneuver.optInt("begin_shape_index", 0)))
                    .coerceIn(beginIndex, legEndIndex)
                val street = maneuver.optJSONArray("street_names")?.optString(0)?.takeIf { it.isNotBlank() }
                val roundaboutExit = if (maneuver.has("roundabout_exit_count") && !maneuver.isNull("roundabout_exit_count")) {
                    maneuver.optInt("roundabout_exit_count", 0).takeIf { it > 0 }
                } else null
                maneuvers.add(
                    RouteManeuver(
                        id = "$legIndex-$mIndex-$beginIndex",
                        type = maneuver.optInt("type", 0),
                        instruction = instruction,
                        verbal = maneuver.optString("verbal_pre_transition_instruction").trim().ifBlank { instruction },
                        beginIndex = beginIndex,
                        endIndex = endIndex,
                        timeSeconds = maneuver.optDouble("time", 0.0),
                        streetName = street,
                        roundaboutExit = roundaboutExit,
                        lanes = LaneGuidance.parse(maneuver.optJSONArray("lanes")),
                        chained = maneuver.optBoolean("verbal_multi_cue"),
                    ),
                )
            }
            val summary = leg.optJSONObject("summary")
            if (summary != null) totalMeters += summary.optDouble("length", 0.0) * 1000.0
        }
        if (coordinates.size < 2) throw ApiException(Strings.tr("La ruta no tiene suficientes puntos."))
        val summary = trip.optJSONObject("summary")
        val meters = if (totalMeters > 0.0) totalMeters else summary?.optDouble("length", 0.0)?.times(1000.0) ?: 0.0
        // Recalcular distancia real sobre la geometría decodificada para coincidir con las maniobras.
        var geometricMeters = 0.0
        for (i in 1 until coordinates.size) geometricMeters += distanceMeters(coordinates[i - 1], coordinates[i])
        val summaryTime = summary?.optDouble("time", 0.0)?.toInt() ?: 0
        return RoutePlan(
            coordinates = coordinates,
            distanceMeters = if (geometricMeters > 0) geometricMeters else meters,
            durationSeconds = summaryTime,
            shape = legs.optJSONObject(0)?.optString("shape").orEmpty(),
            maneuvers = maneuvers.sortedBy { it.beginIndex },
            mode = mode,
            destination = destinationLabel,
            destinationLat = destination.lat,
            destinationLng = destination.lng,
            via = via,
            avoid = avoid,
            legShapes = legShapes,
        )
    }

    /**
     * Límites de velocidad de la ruta. Es un extra: sin conexión, o si el
     * servidor no responde, devuelve lo que haya y la navegación sigue igual.
     */
    suspend fun speedLimits(plan: RoutePlan): List<SpeedLimitEdge> = withContext(Dispatchers.IO) {
        if (!RoutePacksManager.hasNetwork()) return@withContext emptyList()
        plan.legShapes.flatMap { leg ->
            val body = JSONObject()
                .put("encoded_polyline", leg.shape)
                .put("costing", valhallaProfile(plan.mode))
                .put("shape_match", "map_snap")
                .put(
                    "filters",
                    JSONObject().put("action", "include").put(
                        "attributes",
                        JSONArray(listOf("edge.speed_limit", "edge.begin_shape_index", "edge.end_shape_index")),
                    ),
                )
            val request = Request.Builder()
                .url("${AppConfig.VALHALLA_URL}/trace_attributes")
                .post(body.toString().toRequestBody(JSON_MEDIA))
                .build()
            try {
                client.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) emptyList()
                    else SpeedLimits.parse(JSONObject(response.body?.string().orEmpty()), leg.baseIndex)
                }
            } catch (_: IOException) {
                emptyList()
            } catch (_: JSONException) {
                emptyList()
            }
        }
    }

    /** Informe de un cierre inesperado. Va sin sesión para no asociarlo a una cuenta. */
    suspend fun reportClientError(report: JSONObject) {
        rest("POST", "/rpc/report_client_error", token = null, body = report)
    }

    // ── Cuenta, MFA y sesiones ─────────────────────────────────────────────

    private fun authRequestHeaders(token: String, json: Boolean = true): okhttp3.Headers.Builder {
        val builder = okhttp3.Headers.Builder()
            .add("apikey", AppConfig.SUPABASE_ANON_KEY)
            .add("Authorization", "Bearer $token")
            .add("Accept", "application/json")
            .add("Accept-Language", AppLocale.languageTag())
        if (json) builder.add("Content-Type", "application/json")
        return builder
    }

    private suspend fun executeAuth(
        method: String,
        path: String,
        token: String,
        body: JSONObject? = null,
    ): String {
        val url = "${AppConfig.SUPABASE_URL}/auth/v1$path"
        val builder = Request.Builder().url(url).headers(authRequestHeaders(token).build())
        val requestBody = when {
            body != null -> body.toString().toRequestBody(JSON_MEDIA)
            method == "POST" || method == "PUT" || method == "DELETE" -> "".toRequestBody(JSON_MEDIA)
            else -> null
        }
        builder.method(method, requestBody)
        return execute(builder.build())
    }

    suspend fun fetchAccount(token: String): UserAccount {
        val json = JSONObject(executeAuth("GET", "/user", token))
        val factors = ArrayList<MfaFactor>()
        val arr = json.optJSONArray("factors")
        if (arr != null) {
            for (i in 0 until arr.length()) {
                val f = arr.optJSONObject(i) ?: continue
                factors.add(
                    MfaFactor(
                        id = f.optString("id"),
                        friendlyName = f.optStringOrNull("friendly_name"),
                        factorType = f.optString("factor_type"),
                        status = f.optString("status"),
                    ),
                )
            }
        }
        return UserAccount(
            id = json.optString("id"),
            email = json.optStringOrNull("email"),
            emailConfirmedAt = json.optStringOrNull("email_confirmed_at"),
            factors = factors,
        )
    }

    fun assuranceFor(accessToken: String, account: UserAccount?): AuthAssurance {
        var current: String? = null
        try {
            val parts = accessToken.split('.')
            if (parts.size >= 2) {
                val payload = android.util.Base64.decode(parts[1], android.util.Base64.URL_SAFE or android.util.Base64.NO_PADDING or android.util.Base64.NO_WRAP)
                val json = JSONObject(String(payload, Charsets.UTF_8))
                current = json.optStringOrNull("aal")
            }
        } catch (_: Exception) {
        }
        val verified = account?.factors?.any { it.status == "verified" } ?: false
        val next = if (verified) "aal2" else current
        return AuthAssurance(current, next)
    }

    suspend fun mfaEnrollTotp(token: String, friendlyName: String): MfaEnrollment {
        val body = JSONObject()
            .put("factor_type", "totp")
            .put("friendly_name", friendlyName)
            .put("issuer", "Nortia")
        val json = JSONObject(executeAuth("POST", "/factors", token, body))
        val totp = json.optJSONObject("totp")
            ?: throw ApiException(Strings.tr("No pudimos preparar la app de autenticación."))
        val factorId = json.optString("id")
        if (factorId.isBlank()) throw ApiException(Strings.tr("No pudimos preparar la app de autenticación."))
        return MfaEnrollment(
            factorId = factorId,
            qrCodeSvg = totp.optStringOrNull("qr_code"),
            secret = totp.optString("secret"),
            uri = totp.optStringOrNull("uri"),
        )
    }

    suspend fun mfaChallenge(token: String, factorId: String): String {
        val body = JSONObject().put("factor_id", factorId)
        val json = JSONObject(executeAuth("POST", "/factors/$factorId/challenge", token, body))
        val id = json.optString("id")
        if (id.isBlank()) throw ApiException(Strings.tr("No pudimos iniciar la verificación."))
        return id
    }

    private fun parseSessionResponse(json: JSONObject, fallback: UserSession? = null): UserSession {
        val nested = json.optJSONObject("session")
        val source = nested ?: json
        val user = source.optJSONObject("user") ?: json.optJSONObject("user")
        val access = source.optString("access_token").ifBlank { source.optString("accessToken") }
        if (access.isBlank()) throw ApiException(Strings.tr("La respuesta de seguridad no incluyó una sesión."))
        return UserSession(
            accessToken = access,
            refreshToken = source.optStringOrNull("refresh_token") ?: fallback?.refreshToken,
            userId = user?.optString("id")?.takeIf { it.isNotBlank() } ?: fallback?.userId.orEmpty(),
            email = user?.optString("email")?.takeIf { it.isNotBlank() } ?: fallback?.email.orEmpty(),
        )
    }

    suspend fun mfaVerify(
        token: String,
        factorId: String,
        challengeId: String,
        code: String,
        fallback: UserSession? = null,
    ): UserSession {
        val body = JSONObject().put("challenge_id", challengeId).put("code", code.trim())
        val json = JSONObject(executeAuth("POST", "/factors/$factorId/verify", token, body))
        return parseSessionResponse(json, fallback)
    }

    suspend fun mfaChallengeAndVerify(token: String, factorId: String, code: String, fallback: UserSession? = null): UserSession {
        val challengeId = mfaChallenge(token, factorId)
        return mfaVerify(token, factorId, challengeId, code, fallback)
    }

    suspend fun mfaUnenroll(token: String, factorId: String) {
        executeAuth("DELETE", "/factors/$factorId", token)
    }

    suspend fun mfaRecoveryStatus(token: String): Pair<Int, Int> {
        val json = JSONObject(executeAuth("GET", "/factors/recovery-codes", token))
        val total = json.optInt("total", 0)
        val remaining = json.optInt("remaining", json.optInt("codes_remaining", 0))
        return total to remaining
    }

    suspend fun mfaRecoveryGenerate(token: String, friendlyName: String = Strings.tr("Códigos de respaldo")): List<String> {
        val body = JSONObject().put("friendly_name", friendlyName)
        val json = JSONObject(executeAuth("POST", "/factors/recovery-codes", token, body))
        return parseStringArray(json.optJSONArray("codes"))
    }

    suspend fun mfaRecoveryRegenerate(token: String): List<String> {
        val json = JSONObject(executeAuth("POST", "/factors/recovery-codes/regenerate", token))
        return parseStringArray(json.optJSONArray("codes"))
    }

    suspend fun mfaRecoveryVerify(token: String, code: String, fallback: UserSession? = null): UserSession {
        val body = JSONObject().put("code", code.trim())
        val json = JSONObject(executeAuth("POST", "/factors/recovery-codes/verify", token, body))
        return parseSessionResponse(json, fallback)
    }

    suspend fun mfaRecoveryUnenroll(token: String) {
        executeAuth("DELETE", "/factors/recovery-codes", token)
    }

    suspend fun signOutScope(session: UserSession, scope: String) {
        try {
            val url = "${AppConfig.SUPABASE_URL}/auth/v1/logout?scope=$scope"
            val request = Request.Builder()
                .url(url)
                .headers(supabaseHeaders(session.accessToken))
                .post("".toRequestBody(JSON_MEDIA))
                .build()
            execute(request)
        } catch (_: Exception) {
        }
    }

    private fun parseStringArray(arr: JSONArray?): List<String> {
        if (arr == null) return emptyList()
        val result = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            val value = arr.optString(i)
            if (value.isNotBlank()) result.add(value)
        }
        return result
    }

    suspend fun listMySessions(token: String): List<SessionInfo> {
        val body = JSONObject()
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/rest/v1/rpc/list_my_sessions")
            .headers(supabaseHeaders(token))
            .header("Content-Type", "application/json")
            .post(body.toString().toRequestBody(JSON_MEDIA))
            .build()
        val arr = JSONArray(execute(request))
        val result = ArrayList<SessionInfo>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            result.add(
                SessionInfo(
                    id = item.optString("id"),
                    createdAt = item.optStringOrNull("created_at"),
                    updatedAt = item.optStringOrNull("updated_at"),
                    userAgent = item.optStringOrNull("user_agent"),
                    ip = item.optStringOrNull("ip"),
                    aal = item.optStringOrNull("aal"),
                    isCurrent = item.optBoolean("is_current", false),
                ),
            )
        }
        return result
    }

    // ── Preferencias de usuario ─────────────────────────────────────────────

    suspend fun fetchUserSettings(
        token: String,
        userId: String,
        pending: List<JSONObject> = emptyList(),
    ): UserSettingsSnapshot {
        val query = "/user_settings?select=*&user_id=eq.$userId"
        val arr = JSONArray(rest("GET", query, token))
        if (arr.length() == 0) return UserSettingsSnapshot()
        val item = arr.getJSONObject(0)
        for (patch in pending) for (key in patch.keys()) item.put(key, patch.get(key))
        val vehicleJson = item.optJSONObject("vehicle_profile")
        val truck = vehicleJson?.optJSONObject("truck")
        val ebike = vehicleJson?.optJSONObject("ebike")
        val mapMarkerSize = if (item.has("map_marker_size") && !item.isNull("map_marker_size")) {
            val numeric = item.optDouble("map_marker_size", Double.NaN)
            if (numeric.isFinite()) MarkerSizing.normalizeMapMarkerSize(numeric.toFloat()) else null
        } else {
            null
        }
        fun optDoubleOrNull(obj: JSONObject?, key: String): Double? =
            if (obj == null || !obj.has(key) || obj.isNull(key)) null else obj.optDouble(key, Double.NaN).takeIf { it.isFinite() }
        return UserSettingsSnapshot(
            locale = item.optStringOrNull("locale"),
            twoFactorMethod = item.optStringOrNull("two_factor_method"),
            mapStyle = item.optStringOrNull("map_style"),
            mapColorProfiles = if (item.has("map_color_profiles")) {
                val arr = item.optJSONArray("map_color_profiles")
                if (arr == null) {
                    if (item.isNull("map_color_profiles")) emptyList() else parseMapColorProfiles(item.optString("map_color_profiles"))
                } else {
                    MapColorProfile.listFromJson(arr.toString())
                }
            } else {
                null
            },
            mapColorProfileId = item.optStringOrNull("map_color_profile_id"),
            mapColorProfileIdPresent = item.has("map_color_profile_id"),
            map3d = if (item.has("map_3d")) item.optBoolean("map_3d") else null,
            map3dImmersive = if (item.has("map_3d_immersive")) item.optBoolean("map_3d_immersive") else null,
            mapMarkerSize = mapMarkerSize,
            marker = MarkerSettings(
                preset = item.optStringOrNull("marker_preset") ?: "arrow_red",
                customPath = item.optStringOrNull("marker_custom_path"),
                anchor = item.optStringOrNull("marker_anchor") ?: "center",
                scale = if (item.has("marker_scale") && !item.isNull("marker_scale")) {
                    MarkerSizing.normalizeMarkerScale(item.optDouble("marker_scale", 1.0).toFloat())
                } else {
                    1f
                },
                rotation = if (item.has("marker_rotation")) item.optBoolean("marker_rotation", true) else true,
            ),
            voice = VoiceSettings(
                locale = item.optStringOrNull("voice_locale") ?: "es_MX",
                volume = if (item.has("voice_volume") && !item.isNull("voice_volume")) item.optDouble("voice_volume", 0.9).toFloat() else 0.9f,
                rate = if (item.has("voice_rate") && !item.isNull("voice_rate")) item.optDouble("voice_rate", 1.0).toFloat() else 1f,
            ),
            vehicle = VehicleProfile(
                truckHeightM = optDoubleOrNull(truck, "heightM"),
                truckWeightT = optDoubleOrNull(truck, "weightT"),
                truckWidthM = optDoubleOrNull(truck, "widthM"),
                truckLengthM = optDoubleOrNull(truck, "lengthM"),
                ebikeRangeKm = optDoubleOrNull(ebike, "rangeKm"),
            ),
            junction = JunctionSettings(
                mode = item.optStringOrNull("junction_view_mode") ?: "split",
                layout = item.optStringOrNull("junction_view_layout") ?: "auto",
                trigger = item.optStringOrNull("junction_view_trigger") ?: "all_maneuvers",
                distanceM = if (item.has("junction_view_distance_m")) item.optInt("junction_view_distance_m", 200) else 200,
                duration = item.optStringOrNull("junction_view_duration") ?: "until_passed",
            ),
            a11yTextLarge = if (item.has("a11y_text_large")) item.optBoolean("a11y_text_large") else null,
            a11yHighContrast = if (item.has("a11y_high_contrast")) item.optBoolean("a11y_high_contrast") else null,
            a11yReduceMotion = if (item.has("a11y_reduce_motion")) item.optBoolean("a11y_reduce_motion") else null,
            locationConsent = if (item.has("location_consent")) item.optBoolean("location_consent") else null,
            notificationsEnabled = if (item.has("notifications_enabled")) item.optBoolean("notifications_enabled") else null,
        )
    }

    suspend fun updateUserSettings(token: String, userId: String, patch: JSONObject) {
        val body = JSONObject(patch.toString()).put("user_id", userId)
        rest(
            "POST",
            "/user_settings?on_conflict=user_id",
            token,
            body,
            prefer = "resolution=merge-duplicates,return=minimal",
        )
    }

    // ── Recorridos ──────────────────────────────────────────────────────────

    suspend fun fetchTracks(token: String): List<Track> {
        val query = "/tracks?select=id,name,mode,started_at,ended_at,distance_m,ascent_m,duration_s,elevation_profile,waypoints,created_at&order=started_at.desc&limit=200"
        val arr = JSONArray(rest("GET", query, token))
        val result = ArrayList<Track>(arr.length())
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            val profile = parseElevationProfile(item.optJSONArray("elevation_profile"))
            val points = profile.map { GeoPoint(it.lat, it.lng) }
            result.add(
                Track(
                    id = item.optString("id"),
                    userId = null,
                    name = item.optStringOrNull("name") ?: Strings.tr("Recorrido"),
                    mode = item.optString("mode", "walk"),
                    startedAt = item.optString("started_at"),
                    endedAt = item.optStringOrNull("ended_at"),
                    distanceM = item.optDouble("distance_m", 0.0).takeIf { it.isFinite() } ?: 0.0,
                    ascentM = item.optDouble("ascent_m", 0.0).takeIf { it.isFinite() } ?: 0.0,
                    durationS = if (item.has("duration_s") && !item.isNull("duration_s")) item.optInt("duration_s", 0) else 0,
                    points = points,
                    elevationProfile = profile,
                    createdAt = item.optString("created_at"),
                    waypoints = parseWaypoints(item.optJSONArray("waypoints")),
                ),
            )
        }
        return result
    }

    suspend fun upsertTrack(token: String, userId: String, track: Track) {
        val body = JSONObject()
            .put("id", track.id)
            .put("user_id", userId)
            .put("name", track.name)
            .put("mode", track.mode)
            .put("started_at", track.startedAt)
            .put("ended_at", track.endedAt ?: JSONObject.NULL)
            .put("distance_m", track.distanceM)
            .put("ascent_m", track.ascentM)
            .put("duration_s", track.durationS)
            .put("elevation_profile", elevationProfileJson(track.elevationProfile))
            .put("waypoints", waypointsJson(track.waypoints))
            .put("path", trackEwkt(track.points))
        rest(
            "POST",
            "/tracks?on_conflict=id",
            token,
            body,
            prefer = "resolution=merge-duplicates,return=minimal",
        )
    }

    suspend fun deleteTrack(token: String, trackId: String) {
        rest("DELETE", "/tracks?id=eq.$trackId", token, prefer = "return=minimal")
    }

    // ── Mapas sin conexión ─────────────────────────────────────────────────

    suspend fun fetchOfflineRegions(token: String? = null): List<OfflineRegion> {
        val query = "/offline_regions?select=id,slug,name_es,name_en,owner_id,min_lng,min_lat,max_lng,max_lat,min_zoom,max_zoom,version,size_bytes,source_url,is_active&is_active=eq.true&order=name_es.asc"
        val arr = JSONArray(rest("GET", query, token))
        val result = ArrayList<OfflineRegion>(arr.length())
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            result.add(
                OfflineRegion(
                    id = item.optString("id"),
                    slug = item.optString("slug"),
                    nameEs = item.optString("name_es"),
                    nameEn = item.optString("name_en"),
                    ownerId = item.optStringOrNull("owner_id"),
                    minLng = item.optDouble("min_lng"),
                    minLat = item.optDouble("min_lat"),
                    maxLng = item.optDouble("max_lng"),
                    maxLat = item.optDouble("max_lat"),
                    minZoom = item.optInt("min_zoom", 6),
                    maxZoom = item.optInt("max_zoom", 14),
                    version = item.optString("version", "1"),
                    sizeBytes = item.optLong("size_bytes", 0L),
                    sourceUrl = item.optStringOrNull("source_url"),
                    isActive = item.optBoolean("is_active", true),
                ),
            )
        }
        return result
    }

    suspend fun fetchOfflineDownloads(token: String, userId: String): List<OfflineDownloadInfo> {
        val query = "/offline_downloads?select=region_id,status,progress_percent,downloaded_bytes,total_bytes,last_error&user_id=eq.$userId"
        val arr = JSONArray(rest("GET", query, token))
        val result = ArrayList<OfflineDownloadInfo>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            result.add(
                OfflineDownloadInfo(
                    regionId = item.optString("region_id"),
                    status = item.optString("status", "queued"),
                    progressPercent = item.optInt("progress_percent", 0),
                    downloadedBytes = item.optLong("downloaded_bytes", 0L),
                    totalBytes = if (item.has("total_bytes") && !item.isNull("total_bytes")) item.optLong("total_bytes") else null,
                    lastError = item.optStringOrNull("last_error"),
                ),
            )
        }
        return result
    }

    suspend fun upsertOfflineDownload(
        token: String,
        userId: String,
        regionId: String,
        patch: JSONObject,
    ) {
        val body = JSONObject(patch.toString())
            .put("user_id", userId)
            .put("region_id", regionId)
        rest(
            "POST",
            "/offline_downloads?on_conflict=user_id,region_id",
            token,
            body,
            prefer = "resolution=merge-duplicates,return=minimal",
        )
    }

    suspend fun deleteOfflineDownload(token: String, userId: String, regionId: String) {
        rest("DELETE", "/offline_downloads?region_id=eq.$regionId&user_id=eq.$userId", token, prefer = "return=minimal")
    }

    suspend fun createOfflineRegion(
        token: String,
        userId: String,
        name: String,
        minLat: Double,
        minLng: Double,
        maxLat: Double,
        maxLng: Double,
        minZoom: Int,
        maxZoom: Int,
        sizeBytes: Long,
    ): OfflineRegion {
        val id = java.util.UUID.randomUUID().toString()
        val slug = "zona-${id.take(8)}"
        val bounds = "SRID=4326;POLYGON(($minLng $minLat, $maxLng $minLat, $maxLng $maxLat, $minLng $maxLat, $minLng $minLat))"
        val body = JSONObject()
            .put("id", id)
            .put("slug", slug)
            .put("name_es", name.trim())
            .put("name_en", name.trim())
            .put("country_code", "MX")
            .put("owner_id", userId)
            .put("bounds", bounds)
            .put("version", "local-${System.currentTimeMillis()}")
            .put("size_bytes", sizeBytes)
            .put("source_url", "https://tiles.openfreemap.org/planet")
            .put("min_zoom", minZoom)
            .put("max_zoom", maxZoom)
            .put("is_active", true)
        val response = rest("POST", "/offline_regions", token, body, prefer = "return=representation")
        val arr = JSONArray(response)
        val item = arr.optJSONObject(0) ?: throw ApiException(Strings.tr("No pudimos crear la zona sin conexión."))
        return OfflineRegion(
            id = item.optString("id", id),
            slug = item.optString("slug", slug),
            nameEs = item.optString("name_es", name.trim()),
            nameEn = item.optString("name_en", name.trim()),
            ownerId = item.optStringOrNull("owner_id") ?: userId,
            minLng = item.optDouble("min_lng", minLng),
            minLat = item.optDouble("min_lat", minLat),
            maxLng = item.optDouble("max_lng", maxLng),
            maxLat = item.optDouble("max_lat", maxLat),
            minZoom = item.optInt("min_zoom", minZoom),
            maxZoom = item.optInt("max_zoom", maxZoom),
            version = item.optString("version", "1"),
            sizeBytes = item.optLong("size_bytes", sizeBytes),
            sourceUrl = item.optStringOrNull("source_url"),
            isActive = true,
        )
    }

    // ── Legal, versiones y cuenta ──────────────────────────────────────────

    suspend fun fetchActiveLegalDocuments(): List<LegalDocument> {
        val query = "/legal_documents?select=id,type,version,title_es,title_en,content_es,content_en,effective_at,requires_reacceptance&is_active=eq.true&order=effective_at.desc"
        val arr = JSONArray(rest("GET", query, null))
        val result = ArrayList<LegalDocument>()
        val seenTypes = HashSet<String>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            // Nos quedamos con la versión activa más reciente por tipo.
            val type = item.optString("type")
            if (!seenTypes.add(type)) continue
            result.add(
                LegalDocument(
                    id = item.optString("id"),
                    type = type,
                    version = item.optString("version"),
                    titleEs = item.optString("title_es"),
                    titleEn = item.optString("title_en"),
                    contentEs = item.optString("content_es"),
                    contentEn = item.optString("content_en"),
                    effectiveAt = item.optString("effective_at"),
                    requiresReacceptance = item.optBoolean("requires_reacceptance", false),
                ),
            )
        }
        return result
    }

    suspend fun fetchLegalAcceptances(token: String, userId: String): List<LegalAcceptance> {
        val arr = JSONArray(rest("GET", "/legal_acceptances?select=document_id,accepted_at&user_id=eq.$userId", token))
        val result = ArrayList<LegalAcceptance>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            result.add(LegalAcceptance(item.optString("document_id"), item.optString("accepted_at")))
        }
        return result
    }

    suspend fun acceptLegalDocuments(token: String, documentIds: List<String>): List<String> {
        val body = JSONObject().put("document_ids", JSONArray(documentIds))
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/functions/v1/accept-legal")
            .headers(supabaseHeaders(token))
            .header("Content-Type", "application/json")
            .post(body.toString().toRequestBody(JSON_MEDIA))
            .build()
        val json = JSONObject(execute(request))
        return parseStringArray(json.optJSONArray("accepted"))
    }

    suspend fun fetchAppVersions(): List<AppVersionInfo> {
        val query = "/app_versions?select=id,version,notes_es,notes_en,changelog_md,changelog_md_en,released_at,android_version_code,android_apk_path,android_apk_sha256,android_apk_size_bytes&is_stable=eq.true&order=released_at.desc&limit=20"
        val arr = JSONArray(rest("GET", query, null))
        val result = ArrayList<AppVersionInfo>()
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            result.add(
                AppVersionInfo(
                    id = item.optString("id"),
                    version = item.optString("version"),
                    notesEs = item.optStringOrNull("notes_es"),
                    notesEn = item.optStringOrNull("notes_en"),
                    changelogMd = item.optStringOrNull("changelog_md"),
                    changelogMdEn = item.optStringOrNull("changelog_md_en"),
                    releasedAt = item.optString("released_at"),
                    androidVersionCode = if (item.has("android_version_code") && !item.isNull("android_version_code")) item.optInt("android_version_code") else null,
                    androidApkPath = item.optStringOrNull("android_apk_path"),
                    androidApkSha256 = item.optStringOrNull("android_apk_sha256"),
                    androidApkSizeBytes = if (item.has("android_apk_size_bytes") && !item.isNull("android_apk_size_bytes")) item.optLong("android_apk_size_bytes") else null,
                ),
            )
        }
        return result
    }

    suspend fun fetchVersionSettings(): VersionSettings {
        val query = "/global_settings?select=key,value&key=in.(current_version,min_supported_version,min_supported_android_version_code)"
        val arr = JSONArray(rest("GET", query, null))
        var current: String? = null
        var min: String? = null
        var minAndroidCode: Int? = null
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            val value = when {
                item.isNull("value") -> null
                else -> item.optString("value").takeIf { it.isNotBlank() }
            }
            when (item.optString("key")) {
                "current_version" -> current = value
                "min_supported_version" -> min = value
                "min_supported_android_version_code" -> minAndroidCode = value?.toIntOrNull()
            }
        }
        return VersionSettings(current, min, minAndroidCode)
    }

    suspend fun markVersionSeen(token: String, userId: String, versionId: String) {
        val body = JSONObject()
            .put("user_id", userId)
            .put("version_id", versionId)
            .put("seen_at", Instant.now().toString())
        rest(
            "POST",
            "/user_version_seen?on_conflict=user_id,version_id",
            token,
            body,
            prefer = "resolution=merge-duplicates,return=minimal",
        )
    }

    suspend fun fetchStorageUsage(token: String, userId: String): StorageUsage {
        val photos = JSONArray(rest("GET", "/photos?select=size_bytes&user_id=eq.$userId", token))
        var photosBytes = 0L
        for (i in 0 until photos.length()) {
            val item = photos.optJSONObject(i) ?: continue
            photosBytes += item.optLong("size_bytes", 0L).coerceAtLeast(0L)
        }
        var offlineBytes = 0L
        var offlineCount = 0
        try {
            val downloads = fetchOfflineDownloads(token, userId)
            offlineCount = downloads.size
            offlineBytes = downloads.sumOf { it.downloadedBytes.coerceAtLeast(0L) }
        } catch (_: Exception) {
        }
        return StorageUsage(photosBytes, photos.length(), offlineBytes, offlineCount)
    }

    suspend fun fetchStorageQuotas(): StorageQuotas {
        val query = "/global_settings?select=key,value&key=in.(storage_quota_free_mb,storage_quota_premium_mb)"
        val arr = JSONArray(rest("GET", query, null))
        var freeMb = 500.0
        var premiumMb = 2048.0
        for (i in 0 until arr.length()) {
            val item = arr.optJSONObject(i) ?: continue
            val number = item.optDouble("value", Double.NaN).takeIf { it.isFinite() }
                ?: item.optString("value").toDoubleOrNull()
                ?: continue
            if (number <= 0) continue
            when (item.optString("key")) {
                "storage_quota_free_mb" -> freeMb = number
                "storage_quota_premium_mb" -> premiumMb = number
            }
        }
        return StorageQuotas((freeMb * 1024 * 1024).toLong(), (premiumMb * 1024 * 1024).toLong())
    }

    suspend fun exportAccountData(token: String): ExportResult {
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/functions/v1/export-data")
            .headers(supabaseHeaders(token))
            .header("Content-Type", "application/json")
            .post("{}".toRequestBody(JSON_MEDIA))
            .build()
        val json = JSONObject(execute(request))
        val url = json.optString("url")
        if (url.isBlank()) throw ApiException(Strings.tr("No pudimos preparar la exportación."))
        return ExportResult(
            url = url,
            expiresAt = json.optStringOrNull("expiresAt"),
            sizeBytes = json.optLong("sizeBytes", 0L),
        )
    }

    suspend fun deleteAccount(token: String) {
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/functions/v1/delete-account")
            .headers(supabaseHeaders(token))
            .header("Content-Type", "application/json")
            .post("{}".toRequestBody(JSON_MEDIA))
            .build()
        val json = JSONObject(execute(request))
        if (!json.optBoolean("deleted", false)) throw ApiException(Strings.tr("No pudimos eliminar la cuenta."))
    }

    // ── Marcador personalizado ─────────────────────────────────────────────

    suspend fun uploadMarkerImage(token: String, path: String, bytes: ByteArray, mime: String) {
        val encoded = path.split("/").joinToString("/") { Uri.encode(it) }
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/storage/v1/object/markers/$encoded")
            .headers(supabaseHeaders(token))
            .header("Content-Type", mime)
            .header("x-upsert", "true")
            .post(bytes.toRequestBody(mime.toMediaType()))
            .build()
        execute(request)
    }

    suspend fun signedMarkerUrl(token: String, path: String): String? {
        val encoded = path.split("/").joinToString("/") { Uri.encode(it) }
        val url = "${AppConfig.SUPABASE_URL}/storage/v1/object/sign/markers/$encoded"
        val request = Request.Builder()
            .url(url)
            .headers(supabaseHeaders(token))
            .header("Content-Type", "application/json")
            .post(JSONObject().put("expiresIn", 3600).toString().toRequestBody(JSON_MEDIA))
            .build()
        return try {
            val json = JSONObject(execute(request))
            val signed = json.optString("signedURL").ifBlank { json.optString("signedUrl") }
            if (signed.isBlank()) null
            else if (signed.startsWith("http")) signed
            else "${AppConfig.SUPABASE_URL.removeSuffix("/")}/storage/v1/$signed".replace("/storage/v1//", "/storage/v1/")
        } catch (_: Exception) {
            null
        }
    }

    suspend fun deleteMarkerImage(token: String, path: String) {
        val encoded = path.split("/").joinToString("/") { Uri.encode(it) }
        val request = Request.Builder()
            .url("${AppConfig.SUPABASE_URL}/storage/v1/object/markers/$encoded")
            .headers(supabaseHeaders(token))
            .delete()
            .build()
        execute(request)
    }

    suspend fun downloadBytes(url: String): ByteArray? = withContext(Dispatchers.IO) {
        try {
            val request = Request.Builder().url(url).get().build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) null else response.body?.bytes()
            }
        } catch (_: Exception) {
            null
        }
    }

}


private fun parseMapColorProfiles(raw: String): List<MapColorProfile> =
    MapColorProfile.listFromJson(raw)

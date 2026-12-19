package com.nortia.app.data

import com.nortia.app.BuildConfig

object AppConfig {
    const val APP_VERSION_NAME = BuildConfig.VERSION_NAME
    const val PUBLIC_URL = BuildConfig.PUBLIC_URL
    const val SUPABASE_URL = BuildConfig.SUPABASE_URL
    const val VALHALLA_URL = BuildConfig.VALHALLA_URL
    const val SUPABASE_ANON_KEY = BuildConfig.SUPABASE_ANON_KEY
    const val NOMINATIM_URL = "https://nominatim.openstreetmap.org"
    const val OVERPASS_ENDPOINT = "https://overpass-api.de/api/interpreter"
    const val OVERPASS_FALLBACK = "https://maps.mail.ru/osm/tools/overpass/api/interpreter"
    const val PHOTO_BUCKET = "place-photos"
    const val INITIAL_LAT = 24.1426
    const val INITIAL_LNG = -110.3128
    const val INITIAL_ZOOM = 11.5
}

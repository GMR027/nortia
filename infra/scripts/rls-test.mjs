#!/usr/bin/env node
// Prueba local de RLS y Storage. Crea usuarios temporales, comprueba accesos
// cruzados, sube archivos de prueba y limpia todo al terminar.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const ENV_PATH = resolve(ROOT, '.env')

function parseEnv(path) {
  const map = {}
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line || line.startsWith('#') || !line.includes('=')) continue
    const index = line.indexOf('=')
    map[line.slice(0, index)] = line.slice(index + 1).trim()
  }
  return map
}

const env = parseEnv(ENV_PATH)
const BASE = (env.SUPABASE_URL || env.VITE_API_URL || '').replace(/\/$/, '')
const ANON = env.ANON_KEY || env.SUPABASE_ANON_KEY
const SERVICE = env.SERVICE_ROLE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
const PASSWORD = 'Nortia-local-2026'
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2n0sAAAAASUVORK5CYII=',
  'base64',
)

if (!BASE || !ANON || !SERVICE) {
  console.error('❌ Faltan SUPABASE_URL, ANON_KEY o SERVICE_ROLE_KEY en .env.')
  process.exit(1)
}

if (!/^http:\/\/(localhost|127\.0\.0\.1):/.test(BASE)) {
  console.error('❌ Esta prueba solo corre contra el Supabase local (localhost).')
  process.exit(1)
}

const createdUsers = []
const createdVersions = []
const createdLegalDocuments = []
const uploadedObjects = []
let currentVersionBeforeTest = null
let passed = 0

function assert(condition, message) {
  if (!condition) throw new Error(message)
  passed += 1
  console.log(`✅ ${message}`)
}

async function api(path, options = {}) {
  const {
    method = 'GET',
    token = ANON,
    key = ANON,
    body,
    headers = {},
  } = options

  const requestHeaders = {
    apikey: key,
    Authorization: `Bearer ${token}`,
    ...(body !== undefined && !(body instanceof Uint8Array)
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...headers,
  }

  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: requestHeaders,
    body:
      body === undefined
        ? undefined
        : body instanceof Uint8Array
          ? body
          : JSON.stringify(body),
  })

  const text = await response.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = text
  }

  return { status: response.status, ok: response.ok, data, text }
}

async function createUser(label, locale = 'es') {
  const email = `rls-${label}-${Date.now()}@nortia.local`
  const response = await api('/auth/v1/admin/users', {
    method: 'POST',
    token: SERVICE,
    key: SERVICE,
    body: {
      email,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: `RLS ${label}`, locale },
    },
  })

  if (!response.ok) {
    throw new Error(`No pude crear la cuenta ${label}: ${response.status} ${response.text}`)
  }

  const id = response.data?.id || response.data?.user?.id
  if (!id) throw new Error(`La cuenta ${label} no devolvió id.`)
  createdUsers.push(id)

  const session = await api('/auth/v1/token?grant_type=password', {
    method: 'POST',
    token: ANON,
    key: ANON,
    body: { email, password: PASSWORD },
  })

  if (!session.ok || !session.data?.access_token) {
    throw new Error(`No pude iniciar sesión con ${label}: ${session.status} ${session.text}`)
  }

  return { id, email, token: session.data.access_token }
}

async function insertRow(table, row, user) {
  const response = await api(`/rest/v1/${table}?select=id`, {
    method: 'POST',
    token: user.token,
    key: ANON,
    body: row,
    headers: { Prefer: 'return=representation' },
  })

  if (!response.ok) {
    throw new Error(`No pude insertar en ${table}: ${response.status} ${response.text}`)
  }

  return response.data?.[0]?.id
}

async function insertAsService(table, row) {
  const response = await api(`/rest/v1/${table}?select=id`, {
    method: 'POST',
    token: SERVICE,
    key: SERVICE,
    body: row,
    headers: { Prefer: 'return=representation' },
  })

  if (!response.ok) {
    throw new Error(`No pude preparar ${table}: ${response.status} ${response.text}`)
  }

  return response.data?.[0]?.id
}

async function expectNoRows(table, id, user, label) {
  const response = await api(`/rest/v1/${table}?id=eq.${id}&select=id`, {
    token: user.token,
    key: ANON,
  })

  assert(response.ok, `${label}: la consulta respondió ${response.status}`)
  assert(
    Array.isArray(response.data) && response.data.length === 0,
    `${label}: B no puede leer datos de A`,
  )
}

async function upload(bucket, path, user, contentType, body) {
  return api(`/storage/v1/object/${bucket}/${path}`, {
    method: 'POST',
    token: user.token,
    key: ANON,
    body,
    headers: {
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
  })
}

async function download(bucket, path, user) {
  const prefix = user ? 'authenticated' : 'public'
  const token = user ? user.token : ANON
  return api(`/storage/v1/object/${prefix}/${bucket}/${path}`, {
    token,
    key: ANON,
  })
}

async function removeObject(bucket, path) {
  try {
    await api(`/storage/v1/object/${bucket}/${path}`, {
      method: 'DELETE',
      token: SERVICE,
      key: SERVICE,
    })
  } catch {
    // Si el objeto no llegó a crearse, no pasa nada.
  }
}

async function promoteAdmin(user, role = 'admin') {
  const response = await api(`/rest/v1/profiles?id=eq.${user.id}`, {
    method: 'PATCH',
    token: SERVICE,
    key: SERVICE,
    body: { role },
    headers: { Prefer: 'return=representation' },
  })

  if (!response.ok) {
    throw new Error(`No pude promover al admin: ${response.status} ${response.text}`)
  }
}

async function cleanup() {
  console.log('')
  console.log('▶ Limpiando datos de prueba…')

  for (const versionId of createdVersions) {
    await api(`/rest/v1/notifications?data->>version_id=eq.${versionId}`, {
      method: 'DELETE',
      token: SERVICE,
      key: SERVICE,
      headers: { Prefer: 'return=minimal' },
    })
    await api(`/rest/v1/app_versions?id=eq.${versionId}`, {
      method: 'DELETE',
      token: SERVICE,
      key: SERVICE,
      headers: { Prefer: 'return=minimal' },
    })
  }

  if (currentVersionBeforeTest) {
    await api(`/rest/v1/global_settings?key=eq.current_version`, {
      method: 'PATCH',
      token: SERVICE,
      key: SERVICE,
      body: { value: currentVersionBeforeTest },
      headers: { Prefer: 'return=minimal' },
    })
  }

  for (const { bucket, path } of uploadedObjects) {
    await removeObject(bucket, path)
  }

  for (const id of [...createdUsers].reverse()) {
    try {
      await api(`/auth/v1/admin/users/${id}`, {
        method: 'DELETE',
        token: SERVICE,
        key: SERVICE,
      })
    } catch {
      // La limpieza no debe tapar el resultado de la prueba.
    }
  }

  for (const id of createdLegalDocuments.reverse()) {
    await api(`/rest/v1/legal_documents?id=eq.${id}`, {
      method: 'DELETE',
      token: SERVICE,
      key: SERVICE,
      headers: { Prefer: 'return=minimal' },
    })
  }

  console.log('✅ Limpieza terminada.')
}

async function run() {
  const a = await createUser('a', 'es')
  const b = await createUser('b', 'en')
  const c = await createUser('c', 'es')
  const admin = await createUser('admin', 'es')
  await promoteAdmin(admin)
  const superAdmin = await createUser('super-admin', 'es')
  await promoteAdmin(superAdmin, 'super_admin')
  console.log('▶ Cuentas temporales listas. Probando accesos…')

  const placeId = await insertRow(
    'saved_places',
    {
      user_id: a.id,
      name: 'Lugar privado de A',
      latitude: 24.1426,
      longitude: -110.3128,
    },
    a,
  )

  const ownPlace = await api(`/rest/v1/saved_places?id=eq.${placeId}&select=id`, {
    token: a.token,
    key: ANON,
  })
  assert(
    ownPlace.ok && ownPlace.data?.length === 1,
    'A puede leer su propio lugar',
  )
  await expectNoRows('saved_places', placeId, b, 'Lugares')

  const trackId = await insertRow(
    'tracks',
    {
      user_id: a.id,
      mode: 'walk',
      started_at: new Date().toISOString(),
    },
    a,
  )
  await expectNoRows('tracks', trackId, b, 'Tracks')

  const ownTrackElevation = await api(
    `/rest/v1/tracks?id=eq.${trackId}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: {
        ascent_m: 42.5,
        elevation_profile: [
          { lng: -110.3128, lat: 24.1426, ele: 100, d: 0 },
          { lng: -110.31, lat: 24.1456, ele: 142.5, d: 380 },
        ],
      },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    ownTrackElevation.ok &&
      ownTrackElevation.data?.[0]?.ascent_m === 42.5 &&
      ownTrackElevation.data?.[0]?.elevation_profile?.length === 2,
    'A puede guardar ascenso y perfil de elevación',
  )

  const invalidAscent = await api(
    `/rest/v1/tracks?id=eq.${trackId}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { ascent_m: -1 },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(!invalidAscent.ok, 'ascent_m no puede ser negativo')

  const invalidProfile = await api(
    `/rest/v1/tracks?id=eq.${trackId}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { elevation_profile: {} },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(
    !invalidProfile.ok,
    'elevation_profile debe ser un array JSON',
  )

  const ownVehicle = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { vehicle_profile: { truck: { heightM: 4.2 } } },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    ownVehicle.ok &&
      ownVehicle.data?.[0]?.vehicle_profile?.truck?.heightM === 4.2,
    'A puede guardar su perfil de vehículo',
  )

  const crossVehicle = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}&select=vehicle_profile`,
    { token: b.token, key: ANON },
  )
  assert(
    crossVehicle.ok && crossVehicle.data?.length === 0,
    'B no puede leer el perfil de vehículo de A',
  )

  const invalidVehicle = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { vehicle_profile: [] },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(
    !invalidVehicle.ok,
    'vehicle_profile debe ser un objeto JSON',
  )

  const ownJunction = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: {
        junction_view_mode: 'fullscreen',
        junction_view_layout: 'side_by_side',
        junction_view_trigger: 'complex_only',
        junction_view_distance_m: 400,
        junction_view_duration: '5s',
      },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    ownJunction.ok &&
      ownJunction.data?.[0]?.junction_view_mode === 'fullscreen' &&
      ownJunction.data?.[0]?.junction_view_distance_m === 400,
    'A puede guardar sus ajustes de vista de maniobra',
  )

  const crossJunction = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}&select=junction_view_mode,junction_view_distance_m`,
    { token: b.token, key: ANON },
  )
  assert(
    crossJunction.ok && crossJunction.data?.length === 0,
    'B no puede leer los ajustes de vista de maniobra de A',
  )

  const invalidJunction = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { junction_view_distance_m: 2_000 },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(
    !invalidJunction.ok,
    'junction_view_distance_m debe estar entre 100 y 1000',
  )

  const ownMarkerSettings = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: {
        marker_preset: 'car_top',
        marker_anchor: 'bottom',
        marker_scale: 1.2,
        marker_rotation: false,
      },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    ownMarkerSettings.ok &&
      ownMarkerSettings.data?.[0]?.marker_preset === 'car_top' &&
      ownMarkerSettings.data?.[0]?.marker_scale === 1.2,
    'A puede guardar su marcador',
  )

  const crossMarkerSettings = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}&select=marker_preset,marker_scale`,
    { token: b.token, key: ANON },
  )
  assert(
    crossMarkerSettings.ok && crossMarkerSettings.data?.length === 0,
    'B no puede leer el marcador de A',
  )

  const maxMarkerSettings = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { marker_scale: 2 },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    maxMarkerSettings.ok &&
      maxMarkerSettings.data?.[0]?.marker_scale === 2,
    'A puede usar la escala máxima 2.0',
  )

  const invalidMarkerScale = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { marker_scale: 2.1 },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(
    !invalidMarkerScale.ok,
    'marker_scale debe estar entre 0.5 y 2.0',
  )

  const ownVoiceSettings = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: {
        voice_locale: 'en_US',
        voice_volume: 0.8,
        voice_rate: 1.1,
      },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    ownVoiceSettings.ok &&
      ownVoiceSettings.data?.[0]?.voice_locale === 'en_US' &&
      ownVoiceSettings.data?.[0]?.voice_volume === 0.8,
    'A puede guardar sus ajustes de voz',
  )

  const crossVoiceSettings = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}&select=voice_locale,voice_volume`,
    { token: b.token, key: ANON },
  )
  assert(
    crossVoiceSettings.ok && crossVoiceSettings.data?.length === 0,
    'B no puede leer los ajustes de voz de A',
  )

  const invalidVoiceRate = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { voice_rate: 2 },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(
    !invalidVoiceRate.ok,
    'voice_rate debe estar entre 0.7 y 1.3',
  )

  const ownSettingsPrivacy = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: {
        a11y_text_large: true,
        a11y_high_contrast: true,
        a11y_reduce_motion: true,
        location_consent: false,
      },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    ownSettingsPrivacy.ok &&
      ownSettingsPrivacy.data?.[0]?.a11y_text_large === true &&
      ownSettingsPrivacy.data?.[0]?.location_consent === false,
    'A puede guardar accesibilidad y consentimiento de ubicación',
  )

  const crossSettingsPrivacy = await api(
    `/rest/v1/user_settings?user_id=eq.${a.id}&select=a11y_text_large,location_consent`,
    { token: b.token, key: ANON },
  )
  assert(
    crossSettingsPrivacy.ok && crossSettingsPrivacy.data?.length === 0,
    'B no puede leer la accesibilidad de A',
  )

  const ownVisibility = await api(
    `/rest/v1/profiles?id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { profile_visibility: 'public' },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    ownVisibility.ok && ownVisibility.data?.[0]?.profile_visibility === 'public',
    'A puede elegir la visibilidad de su perfil',
  )

  const crossVisibility = await api(
    `/rest/v1/profiles?id=eq.${a.id}&select=profile_visibility`,
    { token: b.token, key: ANON },
  )
  assert(
    crossVisibility.ok && crossVisibility.data?.length === 0,
    'B no puede leer la visibilidad del perfil de A',
  )

  const invalidVisibility = await api(
    `/rest/v1/profiles?id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { profile_visibility: 'friends' },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(
    !invalidVisibility.ok,
    'profile_visibility solo admite private o public',
  )

  const publicRegions = await api(
    '/rest/v1/offline_regions?select=id,slug,min_lng,size_bytes&is_active=eq.true&owner_id=is.null&limit=1',
    { token: ANON, key: ANON },
  )
  assert(
    publicRegions.ok && publicRegions.data?.length === 1,
    'Una región pública se puede leer sin sesión',
  )
  const publicRegionId = publicRegions.data?.[0]?.id
  assert(
    typeof publicRegions.data?.[0]?.min_lng === 'number',
    'La región pública trae su bbox calculada',
  )

  const customRegionId = await insertRow(
    'offline_regions',
    {
      slug: `custom-rls-${Date.now()}`,
      name_es: 'Zona privada de A',
      name_en: 'A private area',
      owner_id: a.id,
      bounds:
        'SRID=4326;POLYGON((-110.33 24.11,-110.28 24.11,-110.28 24.16,-110.33 24.16,-110.33 24.11))',
      size_bytes: 1234,
      source_url: 'https://tiles.openfreemap.org/planet',
      min_zoom: 6,
      max_zoom: 14,
    },
    a,
  )
  const ownCustomRegion = await api(
    `/rest/v1/offline_regions?id=eq.${customRegionId}&select=id,min_lng`,
    { token: a.token, key: ANON },
  )
  assert(
    ownCustomRegion.ok &&
      ownCustomRegion.data?.length === 1 &&
      ownCustomRegion.data?.[0]?.min_lng === -110.33,
    'A puede crear y leer una zona privada',
  )
  await expectNoRows(
    'offline_regions',
    customRegionId,
    b,
    'Zonas privadas',
  )

  const crossRegionUpdate = await api(
    `/rest/v1/offline_regions?id=eq.${customRegionId}`,
    {
      method: 'PATCH',
      token: b.token,
      key: ANON,
      body: { name_es: 'Zona de B' },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    crossRegionUpdate.ok && crossRegionUpdate.data?.length === 0,
    'B no puede editar la zona privada de A',
  )

  const crossRegionDelete = await api(
    `/rest/v1/offline_regions?id=eq.${customRegionId}`,
    {
      method: 'DELETE',
      token: b.token,
      key: ANON,
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    crossRegionDelete.ok && crossRegionDelete.data?.length === 0,
    'B no puede borrar la zona privada de A',
  )

  const publicRegionUpdate = await api(
    `/rest/v1/offline_regions?id=eq.${publicRegionId}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { name_es: 'Región cambiada' },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    publicRegionUpdate.ok && publicRegionUpdate.data?.length === 0,
    'Una cuenta normal no puede editar una región pública',
  )

  const publicRegionInsert = await api('/rest/v1/offline_regions', {
    method: 'POST',
    token: a.token,
    key: ANON,
    body: {
      slug: `public-attempt-${Date.now()}`,
      name_es: 'Intento público',
      name_en: 'Public attempt',
      owner_id: null,
      bounds:
        'SRID=4326;POLYGON((-110.3 24.1,-110.2 24.1,-110.2 24.2,-110.3 24.2,-110.3 24.1))',
      size_bytes: 1000,
      source_url: 'https://tiles.openfreemap.org/planet',
    },
    headers: { Prefer: 'return=representation' },
  })
  assert(
    !publicRegionInsert.ok,
    'Una cuenta normal no puede crear regiones públicas',
  )

  const downloadId = await insertRow(
    'offline_downloads',
    {
      user_id: a.id,
      region_id: customRegionId,
      status: 'downloading',
      progress_percent: 10,
      downloaded_bytes: 100,
      total_bytes: 1000,
    },
    a,
  )
  const ownDownload = await api(
    `/rest/v1/offline_downloads?id=eq.${downloadId}&select=progress_percent`,
    { token: a.token, key: ANON },
  )
  assert(
    ownDownload.ok && ownDownload.data?.[0]?.progress_percent === 10,
    'A puede guardar el progreso de su descarga',
  )
  await expectNoRows(
    'offline_downloads',
    downloadId,
    b,
    'Descargas sin conexión',
  )

  const crossDownloadUpdate = await api(
    `/rest/v1/offline_downloads?id=eq.${downloadId}`,
    {
      method: 'PATCH',
      token: b.token,
      key: ANON,
      body: { progress_percent: 90 },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    crossDownloadUpdate.ok && crossDownloadUpdate.data?.length === 0,
    'B no puede editar la descarga de A',
  )

  const invalidProgress = await api(
    `/rest/v1/offline_downloads?id=eq.${downloadId}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { progress_percent: 101 },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(
    !invalidProgress.ok,
    'progress_percent debe estar entre 0 y 100',
  )

  const ownDownloadUpdate = await api(
    `/rest/v1/offline_downloads?id=eq.${downloadId}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { status: 'ready', progress_percent: 100 },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    ownDownloadUpdate.ok &&
      ownDownloadUpdate.data?.[0]?.status === 'ready',
    'A puede marcar su descarga como lista',
  )

  const customDelete = await api(
    `/rest/v1/offline_regions?id=eq.${customRegionId}`,
    {
      method: 'DELETE',
      token: a.token,
      key: ANON,
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(customDelete.ok, 'A puede borrar su zona privada')

  const notificationId = await insertAsService('notifications', {
    user_id: a.id,
    type: 'system',
    title_es: 'Aviso de prueba',
    title_en: 'Test notice',
    body_es: 'Solo para A',
    body_en: 'Only for A',
  })
  await expectNoRows('notifications', notificationId, b, 'Notificaciones')

  const notificationRead = await api(
    `/rest/v1/notifications?id=eq.${notificationId}&select=category,read_at`,
    { token: a.token, key: ANON },
  )
  assert(
    notificationRead.data?.[0]?.category === 'system',
    'Los avisos nuevos tienen categoría system por defecto',
  )

  const readAttempt = await api(
    `/rest/v1/notifications?id=eq.${notificationId}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { read_at: new Date().toISOString() },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    readAttempt.ok && readAttempt.data?.[0]?.read_at,
    'A puede marcar su aviso como leído',
  )

  const titleAttempt = await api(
    `/rest/v1/notifications?id=eq.${notificationId}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: { title_es: 'Título cambiado' },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(
    !titleAttempt.ok,
    'A solo puede actualizar read_at, no el contenido del aviso',
  )

  const expiredNotificationId = await insertAsService('notifications', {
    user_id: a.id,
    type: 'system',
    category: 'system',
    title_es: 'Aviso caducado',
    title_en: 'Expired notice',
    body_es: 'No debe verse',
    body_en: 'It should not be visible',
    expires_at: new Date(Date.now() - 60_000).toISOString(),
  })
  const expiredRead = await api(
    `/rest/v1/notifications?id=eq.${expiredNotificationId}&select=id`,
    { token: a.token, key: ANON },
  )
  assert(
    expiredRead.ok && expiredRead.data?.length === 0,
    'Los avisos caducados no se leen',
  )

  const ownPreferences = await api(
    `/rest/v1/notification_preferences?user_id=eq.${a.id}`,
    {
      method: 'PATCH',
      token: a.token,
      key: ANON,
      body: {
        notify_social: false,
        push_enabled: true,
        quiet_hours_enabled: false,
      },
      headers: { Prefer: 'return=representation' },
    },
  )
  assert(
    ownPreferences.ok && ownPreferences.data?.[0]?.notify_social === false,
    'A puede guardar sus preferencias de notificaciones',
  )

  const crossPreferences = await api(
    `/rest/v1/notification_preferences?user_id=eq.${a.id}&select=notify_social`,
    { token: b.token, key: ANON },
  )
  assert(
    crossPreferences.ok && crossPreferences.data?.length === 0,
    'B no puede leer las preferencias de A',
  )

  const categoryBlocked = await api(
    '/rest/v1/rpc/notification_push_allowed',
    {
      method: 'POST',
      token: SERVICE,
      key: SERVICE,
      body: { target_user: a.id, target_category: 'social' },
    },
  )
  assert(
    categoryBlocked.ok && categoryBlocked.data === 'category_disabled',
    'La función de push bloquea una categoría desactivada',
  )

  await api(`/rest/v1/notification_preferences?user_id=eq.${a.id}`, {
    method: 'PATCH',
    token: a.token,
    key: ANON,
    body: {
      quiet_hours_enabled: true,
      quiet_hours_start: '00:00',
      quiet_hours_end: '23:59',
      quiet_hours_timezone: 'UTC',
    },
    headers: { Prefer: 'return=minimal' },
  })

  const quietBlocked = await api(
    '/rest/v1/rpc/notification_push_allowed',
    {
      method: 'POST',
      token: SERVICE,
      key: SERVICE,
      body: { target_user: a.id, target_category: 'traffic' },
    },
  )
  assert(
    quietBlocked.ok && quietBlocked.data === 'quiet_hours',
    'La función de push bloquea el horario de silencio',
  )

  await api(`/rest/v1/notification_preferences?user_id=eq.${a.id}`, {
    method: 'PATCH',
    token: a.token,
    key: ANON,
    body: {
      quiet_hours_enabled: false,
      push_enabled: false,
    },
    headers: { Prefer: 'return=minimal' },
  })

  const pushDisabled = await api(
    '/rest/v1/rpc/notification_push_allowed',
    {
      method: 'POST',
      token: SERVICE,
      key: SERVICE,
      body: { target_user: a.id, target_category: 'system' },
    },
  )
  assert(
    pushDisabled.ok && pushDisabled.data === 'push_disabled',
    'La función de push respeta el interruptor general',
  )

  const clientPushAttempt = await api(
    '/rest/v1/rpc/notification_push_allowed',
    {
      method: 'POST',
      token: a.token,
      key: ANON,
      body: { target_user: a.id, target_category: 'system' },
    },
  )
  assert(
    !clientPushAttempt.ok,
    'Una cuenta normal no puede llamar a la función interna de push',
  )

  const archivedNoticeId = await insertAsService('notices', {
    title_es: 'Aviso archivado',
    title_en: 'Archived notice',
    body_es: 'Este aviso ya terminó.',
    body_en: 'This notice has ended.',
    severity: 'info',
    starts_at: new Date(Date.now() - 3_600_000).toISOString(),
    is_active: false,
  })
  const archivedAsA = await api(
    `/rest/v1/notices?id=eq.${archivedNoticeId}&select=id`,
    { token: a.token, key: ANON },
  )
  assert(
    archivedAsA.ok && archivedAsA.data?.length === 1,
    'A puede leer el historial de avisos',
  )

  const archivedAsAnon = await api(
    `/rest/v1/notices?id=eq.${archivedNoticeId}&select=id`,
    { token: ANON, key: ANON },
  )
  assert(
    archivedAsAnon.ok && archivedAsAnon.data?.length === 0,
    'Un invitado no ve avisos archivados',
  )

  const readInsert = await api('/rest/v1/announcement_reads', {
    method: 'POST',
    token: a.token,
    key: ANON,
    body: {
      user_id: a.id,
      announcement_id: archivedNoticeId,
      read_at: new Date().toISOString(),
      dismissed_at: new Date().toISOString(),
    },
    headers: { Prefer: 'return=representation' },
  })
  assert(readInsert.ok, 'A puede guardar un aviso como leído o descartado')

  const crossRead = await api(
    `/rest/v1/announcement_reads?announcement_id=eq.${archivedNoticeId}&select=announcement_id`,
    { token: b.token, key: ANON },
  )
  assert(
    crossRead.ok && crossRead.data?.length === 0,
    'B no puede leer los descartes de A',
  )

  const readForB = await api('/rest/v1/announcement_reads', {
    method: 'POST',
    token: a.token,
    key: ANON,
    body: {
      user_id: b.id,
      announcement_id: archivedNoticeId,
    },
    headers: { Prefer: 'return=minimal' },
  })
  assert(!readForB.ok, 'A no puede crear descartes para B')

  const noticeDelete = await api(
    `/rest/v1/notices?id=eq.${archivedNoticeId}`,
    {
      method: 'DELETE',
      token: SERVICE,
      key: SERVICE,
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(noticeDelete.ok, 'La limpieza del aviso de prueba funciona')

  const seedVersion = await api(
    '/rest/v1/app_versions?version=eq.0.1.0&select=id',
    { token: SERVICE, key: SERVICE },
  )
  const seedVersionId = seedVersion.data?.[0]?.id
  const seenInsert = await api('/rest/v1/user_version_seen', {
    method: 'POST',
    token: a.token,
    key: ANON,
    body: {
      user_id: a.id,
      version_id: seedVersionId,
    },
    headers: { Prefer: 'return=representation' },
  })
  assert(seenInsert.ok, 'A puede marcar una versión como vista')

  const crossSeen = await api(
    `/rest/v1/user_version_seen?version_id=eq.${seedVersionId}&select=version_id`,
    { token: b.token, key: ANON },
  )
  assert(
    crossSeen.ok && crossSeen.data?.length === 0,
    'B no puede leer las versiones vistas de A',
  )

  const testVersion = `9.9.9-rls-${Date.now()}`
  const versionBefore = await api(
    '/rest/v1/global_settings?key=eq.current_version&select=value',
    { token: SERVICE, key: SERVICE },
  )
  currentVersionBeforeTest = versionBefore.data?.[0]?.value ?? '0.1.0'
  const versionId = await insertAsService('app_versions', {
    version: testVersion,
    notes_es: 'Versión de prueba',
    notes_en: 'Test version',
    changelog_md: '## Prueba\n\n- Aviso automático.',
    changelog_md_en: '## Test\n\n- Automatic notice.',
    is_stable: true,
    released_at: new Date().toISOString(),
  })
  assert(Boolean(versionId), 'Se publica una versión estable de prueba')
  if (versionId) createdVersions.push(versionId)

  const versionNotifications = await api(
    `/rest/v1/notifications?select=type,category,data,link_url&user_id=eq.${a.id}&order=created_at.desc&limit=50`,
    { token: a.token, key: ANON },
  )
  const versionNotice = versionNotifications.data?.find(
    (notice) => notice.data?.version_id === versionId,
  )
  assert(
    versionNotice?.category === 'updates' &&
      versionNotice?.link_url?.includes('/whats-new?version='),
    'Publicar una versión crea un aviso de actualización',
  )

  const currentVersion = await api(
    '/rest/v1/global_settings?key=eq.current_version&select=value',
    { token: SERVICE, key: SERVICE },
  )
  assert(
    currentVersion.ok && currentVersion.data?.[0]?.value === testVersion,
    'La versión publicada actualiza current_version',
  )

  await api(`/rest/v1/notifications?data->>version_id=eq.${versionId}`, {
    method: 'DELETE',
    token: SERVICE,
    key: SERVICE,
    headers: { Prefer: 'return=minimal' },
  })
  await api(`/rest/v1/app_versions?id=eq.${versionId}`, {
    method: 'DELETE',
    token: SERVICE,
    key: SERVICE,
    headers: { Prefer: 'return=minimal' },
  })
  await api(`/rest/v1/global_settings?key=eq.current_version`, {
    method: 'PATCH',
    token: SERVICE,
    key: SERVICE,
    body: { value: '0.1.0' },
    headers: { Prefer: 'return=minimal' },
  })

  const seedTerms = await api(
    '/rest/v1/legal_documents?type=eq.terms&is_active=eq.true&select=id,version&order=effective_at.desc&limit=1',
    { token: SERVICE, key: SERVICE },
  )
  const seedTermsId = seedTerms.data?.[0]?.id
  assert(Boolean(seedTermsId), 'Hay unos términos vigentes para aceptar')

  const inactiveLegalId = await insertAsService('legal_documents', {
    type: 'cookies',
    version: `rls-inactive-${Date.now()}`,
    title_es: 'Cookies antiguas',
    title_en: 'Old cookies',
    content_es: '# Historial',
    content_en: '# History',
    is_active: false,
    requires_reacceptance: false,
  })
  createdLegalDocuments.push(inactiveLegalId)

  const inactiveLegalAsAnon = await api(
    `/rest/v1/legal_documents?id=eq.${inactiveLegalId}&select=id`,
    { token: ANON, key: ANON },
  )
  assert(
    inactiveLegalAsAnon.ok && inactiveLegalAsAnon.data?.length === 1,
    'Un invitado puede leer el historial de versiones legales',
  )

  const directLegalInsert = await api('/rest/v1/legal_acceptances', {
    method: 'POST',
    token: a.token,
    key: ANON,
    body: {
      user_id: a.id,
      document_id: seedTermsId,
    },
    headers: { Prefer: 'return=minimal' },
  })
  assert(
    !directLegalInsert.ok,
    'El navegador no puede escribir aceptaciones legales directamente',
  )

  const firstAcceptance = await api('/functions/v1/accept-legal', {
    method: 'POST',
    token: a.token,
    key: ANON,
    body: { document_ids: [seedTermsId] },
  })
  assert(firstAcceptance.ok, 'A puede aceptar los términos vigentes')

  const newTermsId = await insertAsService('legal_documents', {
    type: 'terms',
    version: `rls-terms-${Date.now()}`,
    title_es: 'Términos nuevos',
    title_en: 'New terms',
    content_es: '# Términos nuevos',
    content_en: '# New terms',
    is_active: true,
    requires_reacceptance: true,
  })
  createdLegalDocuments.push(newTermsId)

  const secondAcceptance = await api('/functions/v1/accept-legal', {
    method: 'POST',
    token: a.token,
    key: ANON,
    body: { document_ids: [newTermsId] },
  })
  assert(secondAcceptance.ok, 'A puede aceptar una versión nueva')

  const ownAcceptances = await api(
    `/rest/v1/legal_acceptances?select=document_id,ip_hash&user_id=eq.${a.id}`,
    { token: a.token, key: ANON },
  )
  assert(
    ownAcceptances.ok &&
      ownAcceptances.data?.some((row) => row.document_id === seedTermsId) &&
      ownAcceptances.data?.some((row) => row.document_id === newTermsId),
    'Aceptar una versión nueva conserva la aceptación anterior',
  )
  assert(
    ownAcceptances.data?.every(
      (row) =>
        typeof row.ip_hash === 'string' &&
        /^[0-9a-f]{64}$/.test(row.ip_hash),
    ),
    'Las aceptaciones guardan un hash de IP válido',
  )

  const crossAcceptances = await api(
    `/rest/v1/legal_acceptances?select=document_id&user_id=eq.${a.id}`,
    { token: b.token, key: ANON },
  )
  assert(
    crossAcceptances.ok && crossAcceptances.data?.length === 0,
    'B no puede leer las aceptaciones legales de A',
  )

  const ticketId = await insertRow(
    'support_tickets',
    {
      user_id: a.id,
      subject: 'Ticket de prueba',
      description: 'Solo para A',
    },
    a,
  )
  await expectNoRows('support_tickets', ticketId, b, 'Tickets')

  const exportId = await insertRow(
    'data_exports',
    {
      user_id: a.id,
      status: 'requested',
      format: 'json',
    },
    a,
  )
  await expectNoRows('data_exports', exportId, b, 'Exportaciones')

  const pushId = await insertRow(
    'push_subscriptions',
    {
      user_id: a.id,
      endpoint: `https://example.test/${Date.now()}/${a.id}`,
      p256dh: 'clave-de-prueba',
      auth: 'secreto-de-prueba',
    },
    a,
  )
  await expectNoRows('push_subscriptions', pushId, b, 'Suscripciones push')

  const legalAttempt = await api('/rest/v1/legal_documents', {
    method: 'POST',
    token: a.token,
    key: ANON,
    body: {
      type: 'terms',
      version: 'rls-test',
      title_es: 'Prueba',
      title_en: 'Test',
      content_es: 'No debería entrar',
      content_en: 'It should not be inserted',
    },
    headers: { Prefer: 'return=representation' },
  })
  assert(
    !legalAttempt.ok,
    'Una cuenta normal no puede escribir en legal_documents',
  )

  const avatarPath = `${a.id}/avatar.png`
  uploadedObjects.push({ bucket: 'avatars', path: avatarPath })
  const avatarUpload = await upload('avatars', avatarPath, a, 'image/png', TINY_PNG)
  assert(avatarUpload.ok, 'A puede subir su avatar')

  const publicAvatar = await download('avatars', avatarPath, null)
  assert(publicAvatar.ok, 'El avatar público se puede leer sin sesión')

  const privatePhotoPath = `${a.id}/private.png`
  uploadedObjects.push({ bucket: 'place-photos', path: privatePhotoPath })
  const privateUpload = await upload(
    'place-photos',
    privatePhotoPath,
    a,
    'image/png',
    TINY_PNG,
  )
  assert(privateUpload.ok, 'A puede subir una foto privada')

  const privateRead = await download('place-photos', privatePhotoPath, a)
  assert(privateRead.ok, 'A puede leer su foto privada')

  const privateReadByB = await download('place-photos', privatePhotoPath, b)
  assert(!privateReadByB.ok, 'B no puede leer la foto privada de A')

  const privateReadByAdmin = await download(
    'place-photos',
    privatePhotoPath,
    admin,
  )
  assert(privateReadByAdmin.ok, 'El admin puede leer la foto privada de A')

  const publicPhotoPath = `${a.id}/public.png`
  uploadedObjects.push({ bucket: 'place-photos', path: publicPhotoPath })
  const publicUpload = await upload(
    'place-photos',
    publicPhotoPath,
    a,
    'image/png',
    TINY_PNG,
  )
  assert(publicUpload.ok, 'A puede subir una foto para compartir')

  const publicPhotoId = await insertAsService('photos', {
    user_id: a.id,
    place_id: placeId,
    bucket_name: 'place-photos',
    object_path: publicPhotoPath,
    mime_type: 'image/png',
    size_bytes: TINY_PNG.length,
    status: 'approved',
    visibility: 'public',
  })

  const publicReadByB = await download('place-photos', publicPhotoPath, b)
  assert(publicReadByB.ok, 'B puede leer una foto aprobada y pública')

  const reportAsB = await api('/rest/v1/photo_reports', {
    method: 'POST',
    token: b.token,
    key: ANON,
    body: {
      photo_id: publicPhotoId,
      reporter_id: b.id,
      reason: 'spam',
      source: 'user',
    },
    headers: { Prefer: 'return=representation' },
  })
  assert(reportAsB.ok, 'B puede reportar una foto pública')

  const reportAsA = await api('/rest/v1/photo_reports', {
    method: 'POST',
    token: a.token,
    key: ANON,
    body: {
      photo_id: publicPhotoId,
      reporter_id: a.id,
      reason: 'nudity',
      source: 'user',
    },
    headers: { Prefer: 'return=representation' },
  })
  assert(reportAsA.ok, 'A puede reportar su propia foto')

  const resolvedReport = await api(
    `/rest/v1/photo_reports?id=eq.${reportAsB.data?.[0]?.id}`,
    {
      method: 'PATCH',
      token: SERVICE,
      key: SERVICE,
      body: { resolved_at: new Date().toISOString() },
      headers: { Prefer: 'return=minimal' },
    },
  )
  assert(resolvedReport.ok, 'La administración puede resolver un reporte')

  const reportAsC = await api('/rest/v1/photo_reports', {
    method: 'POST',
    token: c.token,
    key: ANON,
    body: {
      photo_id: publicPhotoId,
      reporter_id: c.id,
      reason: 'violence',
      source: 'user',
    },
    headers: { Prefer: 'return=representation' },
  })
  assert(reportAsC.ok, 'C puede reportar una foto pública')

  const statusAfterTwoOpen = await api(
    `/rest/v1/photos?id=eq.${publicPhotoId}&select=status`,
    { token: a.token, key: ANON },
  )
  assert(
    statusAfterTwoOpen.data?.[0]?.status === 'approved',
    'Dos reportes sin resolver todavía no marcan la foto',
  )

  const reportAsAdmin = await api('/rest/v1/photo_reports', {
    method: 'POST',
    token: admin.token,
    key: ANON,
    body: {
      photo_id: publicPhotoId,
      reporter_id: admin.id,
      reason: 'spam',
      source: 'user',
    },
    headers: { Prefer: 'return=representation' },
  })
  assert(reportAsAdmin.ok, 'La administración puede reportar una foto')

  const statusAfterThreeOpen = await api(
    `/rest/v1/photos?id=eq.${publicPhotoId}&select=status`,
    { token: a.token, key: ANON },
  )
  assert(
    statusAfterThreeOpen.data?.[0]?.status === 'flagged',
    'Tres reportes sin resolver marcan la foto como flagged',
  )

  const publicReadAfterFlagged = await download(
    'place-photos',
    publicPhotoPath,
    b,
  )
  assert(
    !publicReadAfterFlagged.ok,
    'Una foto flagged deja de ser pública',
  )

  const reject = await api(`/rest/v1/photos?id=eq.${publicPhotoId}`, {
    method: 'PATCH',
    token: SERVICE,
    key: SERVICE,
    body: { status: 'rejected' },
    headers: { Prefer: 'return=minimal' },
  })
  assert(reject.ok, 'La administración puede rechazar una foto')

  const notifications = await api(
    `/rest/v1/notifications?select=type,data&user_id=eq.${a.id}`,
    { token: a.token, key: ANON },
  )
  assert(
    notifications.data?.some(
      (notice) =>
        notice.type === 'photo' &&
        notice.data?.photo_id === publicPhotoId,
    ),
    'El rechazo crea un aviso para el dueño',
  )

  const softDelete = await api(`/rest/v1/photos?id=eq.${publicPhotoId}`, {
    method: 'PATCH',
    token: a.token,
    key: ANON,
    body: { deleted_at: new Date().toISOString() },
    headers: { Prefer: 'return=minimal' },
  })
  assert(softDelete.ok, 'A puede quitar una foto sin borrar el archivo')

  const publicReadAfterDelete = await download(
    'place-photos',
    publicPhotoPath,
    b,
  )
  assert(
    !publicReadAfterDelete.ok,
    'Una foto quitada deja de ser pública',
  )

  const oversizedPath = `${a.id}/big.png`
  uploadedObjects.push({ bucket: 'place-photos', path: oversizedPath })
  const oversized = await upload(
    'place-photos',
    oversizedPath,
    a,
    'image/png',
    Buffer.alloc(Math.ceil(2.1 * 1024 * 1024), 1),
  )
  assert(!oversized.ok, 'place-photos rechaza archivos de más de 2 MB')

  const markerPath = `${a.id}/marker.png`
  uploadedObjects.push({ bucket: 'markers', path: markerPath })
  const markerUpload = await upload('markers', markerPath, a, 'image/png', TINY_PNG)
  assert(markerUpload.ok, 'A puede subir un marcador PNG')

  const ownMarkerDownload = await download('markers', markerPath, a)
  assert(ownMarkerDownload.ok, 'A puede descargar su marcador')

  const crossMarkerDownload = await download('markers', markerPath, b)
  assert(
    !crossMarkerDownload.ok,
    'B no puede descargar el marcador de A',
  )

  const markerTextPath = `${a.id}/marker.txt`
  uploadedObjects.push({ bucket: 'markers', path: markerTextPath })
  const markerText = await upload(
    'markers',
    markerTextPath,
    a,
    'text/plain',
    Buffer.from('no debería entrar'),
  )
  assert(!markerText.ok, 'markers rechaza archivos que no son PNG o WebP')

  const exportPath = `${a.id}/export.zip`
  uploadedObjects.push({ bucket: 'user-exports', path: exportPath })
  const exportUpload = await upload(
    'user-exports',
    exportPath,
    a,
    'application/zip',
    Buffer.from('PK\u0003\u0004prueba'),
  )
  assert(exportUpload.ok, 'A puede subir su exportación')

  const exportBefore = await download('user-exports', exportPath, a)
  assert(exportBefore.ok, 'A puede descargar su exportación recién creada')

  const sql = `update storage.objects set created_at = now() - interval '25 hours' where bucket_id = 'user-exports' and name = '${exportPath}';`
  execFileSync(
    'docker',
    [
      'exec',
      '-i',
      'nortia-db',
      'psql',
      '-U',
      'supabase_admin',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      sql,
    ],
    { stdio: 'pipe' },
  )

  const exportAfter = await download('user-exports', exportPath, a)
  assert(!exportAfter.ok, 'user-exports bloquea la descarga después de 24 horas')

  console.log('')
  console.log('▶ Probando el panel de administración…')

  const normalOverview = await api('/rest/v1/rpc/admin_overview', {
    method: 'POST',
    token: c.token,
    key: ANON,
    body: {},
  })
  assert(
    !normalOverview.ok,
    'Una cuenta normal no puede leer las métricas del panel',
  )

  const adminOverview = await api('/rest/v1/rpc/admin_overview', {
    method: 'POST',
    token: admin.token,
    key: ANON,
    body: {},
  })
  assert(
    adminOverview.ok && adminOverview.data?.total_users >= 5,
    'Un admin puede leer las métricas del panel',
  )

  const normalUsers = await api('/rest/v1/rpc/admin_users', {
    method: 'POST',
    token: c.token,
    key: ANON,
    body: { p_search: null, p_limit: 10, p_offset: 0 },
  })
  assert(
    !normalUsers.ok,
    'Una cuenta normal no puede listar cuentas desde el panel',
  )

  const adminUsers = await api('/rest/v1/rpc/admin_users', {
    method: 'POST',
    token: admin.token,
    key: ANON,
    body: { p_search: b.email, p_limit: 10, p_offset: 0 },
  })
  assert(
    adminUsers.ok &&
      adminUsers.data?.length === 1 &&
      adminUsers.data[0].user_id === b.id,
    'Un admin busca cuentas por correo desde el panel',
  )

  const normalDetail = await api('/rest/v1/rpc/admin_user_detail', {
    method: 'POST',
    token: c.token,
    key: ANON,
    body: { p_user_id: a.id },
  })
  assert(
    !normalDetail.ok,
    'Una cuenta normal no puede ver el detalle de otra cuenta',
  )

  const adminDetail = await api('/rest/v1/rpc/admin_user_detail', {
    method: 'POST',
    token: admin.token,
    key: ANON,
    body: { p_user_id: a.id },
  })
  assert(
    adminDetail.ok &&
      adminDetail.data?.id === a.id &&
      adminDetail.data?.places === 1,
    'Un admin ve el detalle y los conteos de una cuenta',
  )

  const normalAudit = await api(
    '/rest/v1/admin_audit_log?select=id&limit=1',
    { token: c.token, key: ANON },
  )
  assert(
    normalAudit.ok && normalAudit.data?.length === 0,
    'Una cuenta normal no puede leer la auditoría',
  )

  const premium = await api('/rest/v1/rpc/admin_set_premium', {
    method: 'POST',
    token: admin.token,
    key: ANON,
    body: { p_user_id: c.id, p_value: true },
  })
  assert(
    premium.ok && premium.data === true,
    'Un admin puede activar Premium en una cuenta',
  )

  const premiumRead = await api(
    `/rest/v1/profiles?id=eq.${c.id}&select=is_premium`,
    { token: c.token, key: ANON },
  )
  assert(
    premiumRead.data?.[0]?.is_premium === true,
    'La cuenta ve su Premium activado',
  )

  const premiumAudit = await api(
    `/rest/v1/admin_audit_log?select=id&action=eq.user_premium_toggled&entity_id=eq.${c.id}`,
    { token: admin.token, key: ANON },
  )
  assert(
    premiumAudit.ok && premiumAudit.data?.length === 1,
    'El cambio de Premium queda en la auditoría',
  )

  const selfPremium = await api(`/rest/v1/profiles?id=eq.${c.id}`, {
    method: 'PATCH',
    token: c.token,
    key: ANON,
    body: { is_premium: false },
    headers: { Prefer: 'return=minimal' },
  })
  assert(
    !selfPremium.ok,
    'Una cuenta no puede darse Premium a sí misma por REST',
  )

  const adminRolePatch = await api(`/rest/v1/profiles?id=eq.${c.id}`, {
    method: 'PATCH',
    token: admin.token,
    key: ANON,
    body: { role: 'admin' },
    headers: { Prefer: 'return=minimal' },
  })
  assert(
    !adminRolePatch.ok,
    'Un admin normal no puede cambiar roles por REST',
  )

  const adminSetRole = await api('/rest/v1/rpc/admin_set_role', {
    method: 'POST',
    token: admin.token,
    key: ANON,
    body: { p_user_id: c.id, p_role: 'admin' },
  })
  assert(
    !adminSetRole.ok,
    'Un admin normal tampoco puede cambiar roles por la función del panel',
  )

  const promoted = await api('/rest/v1/rpc/admin_set_role', {
    method: 'POST',
    token: superAdmin.token,
    key: ANON,
    body: { p_user_id: c.id, p_role: 'admin' },
  })
  assert(
    promoted.ok && promoted.data === 'admin',
    'Un super-admin puede promover a admin',
  )

  const cRole = await api(`/rest/v1/profiles?id=eq.${c.id}&select=role`, {
    token: c.token,
    key: ANON,
  })
  assert(
    cRole.data?.[0]?.role === 'admin',
    'La cuenta promovida ya tiene el rol admin',
  )

  const adminDeleteAdmin = await api('/functions/v1/admin-delete-user', {
    method: 'POST',
    token: admin.token,
    key: ANON,
    body: { user_id: c.id },
  })
  assert(
    adminDeleteAdmin.status === 403,
    'Un admin normal no puede borrar a otro admin',
  )

  const adminDeleteSelf = await api('/functions/v1/admin-delete-user', {
    method: 'POST',
    token: admin.token,
    key: ANON,
    body: { user_id: admin.id },
  })
  assert(
    adminDeleteSelf.status === 400,
    'Un admin no puede borrarse a sí mismo',
  )

  const adminDeleteSuper = await api('/functions/v1/admin-delete-user', {
    method: 'POST',
    token: admin.token,
    key: ANON,
    body: { user_id: superAdmin.id },
  })
  assert(
    adminDeleteSuper.status === 403,
    'Un admin normal no puede borrar a un super-admin',
  )

  const normalDelete = await api('/functions/v1/admin-delete-user', {
    method: 'POST',
    token: b.token,
    key: ANON,
    body: { user_id: a.id },
  })
  assert(
    normalDelete.status === 403,
    'Una cuenta normal no puede borrar cuentas',
  )

  const demoted = await api('/rest/v1/rpc/admin_set_role', {
    method: 'POST',
    token: superAdmin.token,
    key: ANON,
    body: { p_user_id: c.id, p_role: 'user' },
  })
  assert(
    demoted.ok && demoted.data === 'user',
    'Un super-admin puede degradar a una cuenta',
  )

  const selfDemote = await api('/rest/v1/rpc/admin_set_role', {
    method: 'POST',
    token: superAdmin.token,
    key: ANON,
    body: { p_user_id: superAdmin.id, p_role: 'admin' },
  })
  assert(
    !selfDemote.ok,
    'Un super-admin no puede cambiarse el rol a sí mismo',
  )

  const grantSuper = await api('/rest/v1/rpc/admin_set_role', {
    method: 'POST',
    token: superAdmin.token,
    key: ANON,
    body: { p_user_id: c.id, p_role: 'super_admin' },
  })
  assert(
    !grantSuper.ok,
    'El panel no permite asignar el rol super_admin',
  )

  const roleAudit = await api(
    `/rest/v1/admin_audit_log?select=id&action=eq.user_role_changed&entity_id=eq.${c.id}`,
    { token: admin.token, key: ANON },
  )
  assert(
    roleAudit.ok && roleAudit.data?.length === 2,
    'Cada cambio de rol queda en la auditoría',
  )

  console.log('')
  console.log(`🎉 ${passed} comprobaciones pasaron.`)
}

try {
  await run()
} catch (error) {
  console.error('')
  console.error(`❌ ${error.message}`)
  process.exitCode = 1
} finally {
  await cleanup()
}

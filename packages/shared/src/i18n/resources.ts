import type { Resource } from 'i18next'
import enAdmin from './en/admin.json'
import enAnnouncements from './en/announcements.json'
import enAuth from './en/auth.json'
import enCommon from './en/common.json'
import enErrors from './en/errors.json'
import enLegal from './en/legal.json'
import enMap from './en/map.json'
import enNavigation from './en/navigation.json'
import enNotifications from './en/notifications.json'
import enPlaces from './en/places.json'
import enRouting from './en/routing.json'
import enSettings from './en/settings.json'
import enSupport from './en/support.json'
import enSync from './en/sync.json'
import enTracks from './en/tracks.json'
import esAdmin from './es/admin.json'
import esAnnouncements from './es/announcements.json'
import esAuth from './es/auth.json'
import esCommon from './es/common.json'
import esErrors from './es/errors.json'
import esLegal from './es/legal.json'
import esMap from './es/map.json'
import esNavigation from './es/navigation.json'
import esNotifications from './es/notifications.json'
import esPlaces from './es/places.json'
import esRouting from './es/routing.json'
import esSettings from './es/settings.json'
import esSupport from './es/support.json'
import esSync from './es/sync.json'
import esTracks from './es/tracks.json'

/**
 * Todos los textos de la app viven aquí, separados por idioma y por tema.
 * En simple: es el diccionario que la app consulta para hablar español o inglés.
 */
export const resources: Resource = {
  es: {
    common: esCommon,
    auth: esAuth,
    map: esMap,
    places: esPlaces,
    routing: esRouting,
    navigation: esNavigation,
    settings: esSettings,
    notifications: esNotifications,
    announcements: esAnnouncements,
    legal: esLegal,
    errors: esErrors,
    tracks: esTracks,
    sync: esSync,
    support: esSupport,
    admin: esAdmin,
  },
  en: {
    common: enCommon,
    auth: enAuth,
    map: enMap,
    places: enPlaces,
    routing: enRouting,
    navigation: enNavigation,
    settings: enSettings,
    notifications: enNotifications,
    announcements: enAnnouncements,
    legal: enLegal,
    errors: enErrors,
    tracks: enTracks,
    sync: enSync,
    support: enSupport,
    admin: enAdmin,
  },
}

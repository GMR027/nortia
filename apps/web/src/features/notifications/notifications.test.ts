import { describe, expect, it } from 'vitest'
import {
  categoryEnabled,
  defaultNotificationPreferences,
  enabledCategories,
  isWithinQuietHours,
  quietHoursActive,
  unreadCount,
  visibleNotifications,
} from './preferences'
import { groupNotifications } from './grouping'
import type {
  NotificationCategory,
  NotificationPreferences,
  NotificationRow,
} from './types'

const USER_ID = '00000000-0000-0000-0000-000000000001'

function notification(
  overrides: Partial<NotificationRow> & {
    id?: string
    category?: NotificationCategory
    created_at?: string
    read_at?: string | null
    expires_at?: string
  } = {},
): NotificationRow {
  return {
    id: overrides.id ?? crypto.randomUUID(),
    user_id: USER_ID,
    type: 'system',
    category: overrides.category ?? 'system',
    title_es: 'Aviso',
    title_en: 'Notice',
    body_es: 'Cuerpo',
    body_en: 'Body',
    data: {},
    link_url: null,
    read_at: overrides.read_at ?? null,
    created_at: overrides.created_at ?? new Date().toISOString(),
    expires_at:
      overrides.expires_at ??
      new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  }
}

function preferences(
  overrides: Partial<NotificationPreferences> = {},
): NotificationPreferences {
  return {
    ...defaultNotificationPreferences(USER_ID),
    ...overrides,
  }
}

describe('preferencias de notificaciones', () => {
  it('empieza con todas las categorías activas y el silencio apagado', () => {
    const prefs = defaultNotificationPreferences(USER_ID)
    expect(enabledCategories(prefs)).toEqual([
      'system',
      'traffic',
      'updates',
      'social',
      'promotions',
    ])
    expect(categoryEnabled(prefs, 'social')).toBe(true)
    expect(prefs.quiet_hours_enabled).toBe(false)
  })

  it('oculta las categorías desactivadas y no las cuenta como no leídas', () => {
    const prefs = preferences({ notify_social: false })
    const visible = notification({ category: 'system' })
    const hidden = notification({ category: 'social' })

    expect(categoryEnabled(prefs, 'social')).toBe(false)
    expect(visibleNotifications([visible, hidden], prefs)).toEqual([visible])
    expect(unreadCount([visible, hidden], prefs)).toBe(1)
  })

  it('no cuenta ni muestra los avisos caducados', () => {
    const now = new Date('2026-12-12T12:00:00.000Z')
    const active = notification({ expires_at: '2026-12-13T12:00:00.000Z' })
    const expired = notification({ expires_at: '2026-12-11T12:00:00.000Z' })

    expect(visibleNotifications([active, expired], preferences(), now)).toEqual([
      active,
    ])
    expect(unreadCount([active, expired], preferences(), now)).toBe(1)
  })

  it('considera leído un aviso con read_at', () => {
    const read = notification({ read_at: '2026-12-12T10:00:00.000Z' })
    expect(unreadCount([read], preferences())).toBe(0)
  })
})

describe('horario de silencio', () => {
  it('entiende un rango nocturno que cruza la medianoche', () => {
    expect(
      isWithinQuietHours(
        '22:00',
        '07:00',
        'UTC',
        new Date('2026-12-12T23:30:00.000Z'),
      ),
    ).toBe(true)
    expect(
      isWithinQuietHours(
        '22:00',
        '07:00',
        'UTC',
        new Date('2026-12-12T06:30:00.000Z'),
      ),
    ).toBe(true)
    expect(
      isWithinQuietHours(
        '22:00',
        '07:00',
        'UTC',
        new Date('2026-12-12T12:00:00.000Z'),
      ),
    ).toBe(false)
  })

  it('entiende un rango diurno', () => {
    expect(
      isWithinQuietHours(
        '09:00',
        '17:00',
        'UTC',
        new Date('2026-12-12T10:00:00.000Z'),
      ),
    ).toBe(true)
    expect(
      isWithinQuietHours(
        '09:00',
        '17:00',
        'UTC',
        new Date('2026-12-12T18:00:00.000Z'),
      ),
    ).toBe(false)
  })

  it('trata un rango igual como silencio total y no rompe con zonas inválidas', () => {
    expect(
      isWithinQuietHours(
        '08:00',
        '08:00',
        'UTC',
        new Date('2026-12-12T10:00:00.000Z'),
      ),
    ).toBe(true)
    expect(
      isWithinQuietHours(
        '22:00',
        '07:00',
        'Zona/Que-No-Existe',
        new Date('2026-12-12T23:30:00.000Z'),
      ),
    ).toBe(false)
  })

  it('solo está activo si la persona lo encendió', () => {
    const prefs = preferences({
      quiet_hours_enabled: true,
      quiet_hours_start: '00:00',
      quiet_hours_end: '23:59',
      quiet_hours_timezone: 'UTC',
    })
    expect(
      quietHoursActive(prefs, new Date('2026-12-12T12:00:00.000Z')),
    ).toBe(true)
    expect(
      quietHoursActive(
        { ...prefs, quiet_hours_enabled: false },
        new Date('2026-12-12T12:00:00.000Z'),
      ),
    ).toBe(false)
  })
})

describe('agrupación por fecha', () => {
  const now = new Date(2026, 11, 12, 12, 0, 0)

  function at(daysAgo: number, hour = 10): string {
    return new Date(2026, 11, 12 - daysAgo, hour, 0, 0).toISOString()
  }

  it('separa hoy, ayer, esta semana y anteriores en ese orden', () => {
    const groups = groupNotifications(
      [
        notification({ id: 'today', created_at: at(0) }),
        notification({ id: 'yesterday', created_at: at(1) }),
        notification({ id: 'week', created_at: at(4) }),
        notification({ id: 'earlier', created_at: at(20) }),
      ],
      now,
    )

    expect(groups.map((group) => group.key)).toEqual([
      'today',
      'yesterday',
      'week',
      'earlier',
    ])
    expect(groups.map((group) => group.items.map((item) => item.id))).toEqual([
      ['today'],
      ['yesterday'],
      ['week'],
      ['earlier'],
    ])
  })

  it('omite los grupos vacíos y ordena cada grupo de más nuevo a más viejo', () => {
    const groups = groupNotifications(
      [
        notification({ id: 'old', created_at: at(0, 8) }),
        notification({ id: 'new', created_at: at(0, 11) }),
      ],
      now,
    )

    expect(groups).toHaveLength(1)
    expect(groups[0].items.map((item) => item.id)).toEqual(['new', 'old'])
  })
})

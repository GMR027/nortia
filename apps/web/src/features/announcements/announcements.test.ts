import { describe, expect, it } from 'vitest'
import { pickBannerNotice, sortBySeverity } from './severity'
import type { AnnouncementRead, NoticeRow } from './types'

const now = new Date('2026-12-12T12:00:00.000Z')

function notice(overrides: Partial<NoticeRow> = {}): NoticeRow {
  return {
    id: overrides.id ?? crypto.randomUUID(),
    title_es: 'Aviso',
    title_en: 'Notice',
    body_es: 'Cuerpo',
    body_en: 'Body',
    severity: overrides.severity ?? 'info',
    link_url: null,
    starts_at: overrides.starts_at ?? '2026-12-12T10:00:00.000Z',
    ends_at: overrides.ends_at ?? null,
    is_active: overrides.is_active ?? true,
    created_at: overrides.created_at ?? '2026-12-12T10:00:00.000Z',
    ...overrides,
  }
}

function read(
  announcementId: string,
  dismissedAt: string | null,
): AnnouncementRead {
  return {
    announcement_id: announcementId,
    read_at: dismissedAt,
    dismissed_at: dismissedAt,
  }
}

describe('avisos', () => {
  it('ordena por severidad y, en empate, por fecha más reciente', () => {
    const oldCritical = notice({
      id: 'critical-old',
      severity: 'critical',
      starts_at: '2026-12-10T10:00:00.000Z',
    })
    const newCritical = notice({
      id: 'critical-new',
      severity: 'critical',
      starts_at: '2026-12-11T10:00:00.000Z',
    })
    const warning = notice({ id: 'warning', severity: 'warning' })

    expect(
      sortBySeverity([warning, oldCritical, newCritical]).map(
        (item) => item.id,
      ),
    ).toEqual(['critical-new', 'critical-old', 'warning'])
  })

  it('elige el aviso crítico aunque haya otros activos', () => {
    const info = notice({ id: 'info', severity: 'info' })
    const critical = notice({ id: 'critical', severity: 'critical' })
    expect(pickBannerNotice([info, critical], [], new Set(), now)?.id).toBe(
      'critical',
    )
  })

  it('salta los avisos descartados y muestra el siguiente', () => {
    const critical = notice({ id: 'critical', severity: 'critical' })
    const warning = notice({ id: 'warning', severity: 'warning' })

    expect(
      pickBannerNotice([critical, warning], [read('critical', '2026-12-12T11:00:00.000Z')], new Set(), now)?.id,
    ).toBe('warning')

    expect(
      pickBannerNotice([critical, warning], [], new Set(['critical', 'warning']), now),
    ).toBeNull()
  })

  it('ignora avisos futuros, terminados o desactivados', () => {
    const future = notice({
      id: 'future',
      starts_at: '2026-12-13T10:00:00.000Z',
    })
    const ended = notice({
      id: 'ended',
      ends_at: '2026-12-12T11:00:00.000Z',
    })
    const inactive = notice({ id: 'inactive', is_active: false })

    expect(pickBannerNotice([future, ended, inactive], [], new Set(), now)).toBeNull()
  })
})

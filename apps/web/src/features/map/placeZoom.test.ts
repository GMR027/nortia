import { describe, expect, it } from 'vitest'
import { zoomForPlaceType } from './placeZoom'

describe('zoom al elegir un lugar', () => {
  it('aleja para país y estado', () => {
    expect(zoomForPlaceType('country')).toBe(5)
    expect(zoomForPlaceType('state')).toBe(8)
  })

  it('usa zoom de ciudad para una ciudad', () => {
    expect(zoomForPlaceType('city')).toBe(12)
  })

  it('acerca para calles o lugares sin tipo', () => {
    expect(zoomForPlaceType('road')).toBe(15)
    expect(zoomForPlaceType(undefined)).toBe(15)
  })
})

import { useEffect } from 'react'
import { Marker } from 'maplibre-gl'
import { useMap } from '../map/MapContext'
import { useParking } from './ParkingContext'

function createParkingElement(): HTMLDivElement {
  const element = document.createElement('div')
  element.setAttribute('data-testid', 'parking-marker')
  element.setAttribute('aria-hidden', 'true')
  element.style.pointerEvents = 'none'
  element.style.width = '44px'
  element.style.height = '56px'
  element.style.filter = 'drop-shadow(0 2px 4px rgba(0, 0, 0, 0.35))'
  element.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 56" width="44" height="56">
    <ellipse cx="22" cy="52" rx="10" ry="3" fill="rgba(0, 0, 0, 0.35)" />
    <path d="M22 50 C10 34 6 26 6 19 a16 16 0 1 1 32 0 c0 7-4 15-16 31z" fill="#16222e" stroke="#f2c200" stroke-width="3" />
    <circle cx="22" cy="19" r="9.5" fill="#f2c200" />
    <text x="22" y="24" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="800" fill="#0b1a2b">P</text>
  </svg>`
  return element
}

export function ParkingLayer() {
  const { map } = useMap()
  const { parking } = useParking()

  useEffect(() => {
    if (!map || !parking) return

    const marker = new Marker({
      element: createParkingElement(),
      anchor: 'bottom',
    })
      .setLngLat([parking.longitude, parking.latitude])
      .addTo(map)

    return () => {
      marker.remove()
    }
  }, [map, parking])

  return null
}

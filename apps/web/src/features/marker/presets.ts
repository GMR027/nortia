import arrowRed from '../../assets/markers/arrow-red.svg?url'
import bikeTop from '../../assets/markers/bike-top.svg?url'
import carTop from '../../assets/markers/car-top.svg?url'
import motoTop from '../../assets/markers/moto-top.svg?url'
import pedestrian from '../../assets/markers/pedestrian.svg?url'
import suvTop from '../../assets/markers/suv-top.svg?url'
import truckTop from '../../assets/markers/truck-top.svg?url'
import type { MarkerPreset } from './types'

type PresetDefinition = {
  value: Exclude<MarkerPreset, 'custom_png'>
  labelKey: string
  asset: string
}

export const MARKER_PRESET_DEFINITIONS: PresetDefinition[] = [
  { value: 'arrow_red', labelKey: 'markerPresetArrow', asset: arrowRed },
  { value: 'car_top', labelKey: 'markerPresetCar', asset: carTop },
  { value: 'suv_top', labelKey: 'markerPresetSuv', asset: suvTop },
  { value: 'moto_top', labelKey: 'markerPresetMoto', asset: motoTop },
  { value: 'bike_top', labelKey: 'markerPresetBike', asset: bikeTop },
  { value: 'truck_top', labelKey: 'markerPresetTruck', asset: truckTop },
  { value: 'pedestrian', labelKey: 'markerPresetPedestrian', asset: pedestrian },
]

const PRESET_ASSETS = Object.fromEntries(
  MARKER_PRESET_DEFINITIONS.map((preset) => [preset.value, preset.asset]),
) as Record<Exclude<MarkerPreset, 'custom_png'>, string>

/** Devuelve el SVG del preset o la flecha si el valor no existe. */
export function markerPresetAsset(preset: MarkerPreset): string {
  if (preset === 'custom_png') return PRESET_ASSETS.arrow_red
  return PRESET_ASSETS[preset] ?? PRESET_ASSETS.arrow_red
}

export function markerPresetLabelKey(preset: MarkerPreset): string {
  if (preset === 'custom_png') return 'markerPresetCustom'
  return (
    MARKER_PRESET_DEFINITIONS.find((item) => item.value === preset)?.labelKey ??
    'markerPresetArrow'
  )
}

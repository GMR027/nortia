import arrowRed from '../../assets/markers/arrow-red.svg?url'
import bikeBasket from '../../assets/markers/bike-basket.png?url'
import bikeBlack from '../../assets/markers/bike-black.png?url'
import bikeGreen from '../../assets/markers/bike-green.png?url'
import bikeOrange from '../../assets/markers/bike-orange.png?url'
import carBlueCoupe from '../../assets/markers/car-blue-coupe.png?url'
import carRedCoupe from '../../assets/markers/car-red-coupe.png?url'
import carWhite from '../../assets/markers/car-white.png?url'
import motoBlue from '../../assets/markers/moto-blue.png?url'
import motoWhite from '../../assets/markers/moto-white.png?url'
import pedestrian from '../../assets/markers/pedestrian.svg?url'
import scooterBlue from '../../assets/markers/scooter-blue.png?url'
import scooterYellow from '../../assets/markers/scooter-yellow.png?url'
import suvBlue from '../../assets/markers/suv-blue.png?url'
import suvSilver from '../../assets/markers/suv-silver.png?url'
import truckTop from '../../assets/markers/truck-top.png?url'
import type { MarkerPreset } from './types'

type PresetDefinition = {
  value: Exclude<MarkerPreset, 'custom_png'>
  labelKey: string
  asset: string
}

export const MARKER_PRESET_DEFINITIONS: PresetDefinition[] = [
  { value: 'arrow_red', labelKey: 'markerPresetArrow', asset: arrowRed },
  { value: 'car_top', labelKey: 'markerPresetCar', asset: carWhite },
  { value: 'suv_top', labelKey: 'markerPresetSuv', asset: suvSilver },
  { value: 'car_blue_coupe', labelKey: 'markerPresetBlueCoupe', asset: carBlueCoupe },
  { value: 'car_red_coupe', labelKey: 'markerPresetRedCoupe', asset: carRedCoupe },
  { value: 'suv_blue', labelKey: 'markerPresetBlueSuv', asset: suvBlue },
  { value: 'bike_top', labelKey: 'markerPresetBike', asset: bikeOrange },
  { value: 'bike_basket', labelKey: 'markerPresetBikeBasket', asset: bikeBasket },
  { value: 'bike_green', labelKey: 'markerPresetBikeGreen', asset: bikeGreen },
  { value: 'bike_black', labelKey: 'markerPresetBikeBlack', asset: bikeBlack },
  { value: 'moto_top', labelKey: 'markerPresetMoto', asset: motoBlue },
  { value: 'moto_white', labelKey: 'markerPresetMotoWhite', asset: motoWhite },
  { value: 'scooter_yellow', labelKey: 'markerPresetScooterYellow', asset: scooterYellow },
  { value: 'scooter_blue', labelKey: 'markerPresetScooterBlue', asset: scooterBlue },
  { value: 'truck_top', labelKey: 'markerPresetTruck', asset: truckTop },
  { value: 'pedestrian', labelKey: 'markerPresetPedestrian', asset: pedestrian },
]

const PRESET_ASSETS = Object.fromEntries(
  MARKER_PRESET_DEFINITIONS.map((preset) => [preset.value, preset.asset]),
) as Record<Exclude<MarkerPreset, 'custom_png'>, string>

/** Devuelve la imagen del preset o la flecha si el valor no existe. */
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

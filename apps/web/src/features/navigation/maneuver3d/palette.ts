import type { ManeuverTheme } from './types'

export type ManeuverPalette = {
  background: string
  skyTop: string
  skyHorizon: string
  backdrop: string
  fog: string
  daylight: boolean
  textured: boolean
  terrainEnabled: boolean

  // Terreno y cobertura
  grass: string
  grassDry: string
  grassForest: string
  grassPark: string
  grassCampus: string
  soil: string
  rock: string
  sand: string
  urban: string
  urbanLight: string
  commercial: string
  industrial: string
  wetland: string
  farmland: string
  pitch: string
  terrainBackdrop: string
  water: string
  waterDeep: string
  waterShore: string

  // Vialidad
  roadTop: string
  roadTopAlt: string
  roadSide: string
  roadUnpaved: string
  roadCurbTop: string
  roadCurbSide: string
  pathTop: string
  railBallast: string
  railSleeper: string
  railSteel: string
  laneMarking: string
  centerMarking: string
  crosswalk: string

  // Ruta
  routeTop: string
  routeHighlight: string
  routeSide: string
  routeGlow: string

  // Edificios
  buildingTops: string[]
  buildingWalls: string[]
  buildingAccent: string
  windowGlass: string
  windowReflection: string
  windowLit: string
  roofUnit: string

  // Estructuras
  bridgeDeckTop: string
  bridgeDeckSide: string
  bridgeGirder: string
  bridgeBarrierTop: string
  bridgeBarrierSide: string
  bridgePillar: string
  steel: string
  signGreen: string
  signWhite: string

  // Vegetación y mobiliario
  treeTrunk: string
  treeCanopy: string[]
  treeConifer: string[]
  vehicleColors: string[]
  vehicleGlass: string
  vehicleTire: string
  lampPole: string
  lampLight: string

  // Iluminación
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  ambient: string
  ambientIntensity: number
  sun: string
  sunIntensity: number
  exposure: number
  shadowOpacity: number

  // Áreas oscuras del tema diorama
  areaLanduse: string
  areaPark: string
  areaWater: string
  groundShadow: string
}

const infra: ManeuverPalette = {
  background: '#dfeaf2',
  skyTop: '#2a66b0',
  skyHorizon: '#bfd8ee',
  backdrop: '#75865c',
  fog: '#cddfea',
  daylight: true,
  textured: true,
  terrainEnabled: true,

  grass: '#6a8651',
  grassDry: '#969a6b',
  grassForest: '#476a40',
  grassPark: '#6d9755',
  grassCampus: '#7a955f',
  soil: '#85755a',
  rock: '#969286',
  sand: '#c9b78f',
  urban: '#8e897c',
  urbanLight: '#a19784',
  commercial: '#9a9385',
  industrial: '#92928b',
  wetland: '#667e5b',
  farmland: '#9b9a65',
  pitch: '#70a05b',
  terrainBackdrop: '#6e8354',
  water: '#487d99',
  waterDeep: '#365f76',
  waterShore: '#8ba5a0',

  roadTop: '#4b4e53',
  roadTopAlt: '#55585d',
  roadSide: '#35383c',
  roadUnpaved: '#a39170',
  roadCurbTop: '#bdb8ab',
  roadCurbSide: '#908c81',
  pathTop: '#aea591',
  railBallast: '#797165',
  railSleeper: '#4c3d30',
  railSteel: '#959ba0',
  laneMarking: '#f2f0e7',
  centerMarking: '#e7bc3c',
  crosswalk: '#f5f3ea',

  routeTop: '#f5b400',
  routeHighlight: '#ffd65b',
  routeSide: '#b17e00',
  routeGlow: '#ffc31c',

  buildingTops: [
    '#a86b55',
    '#ba7d63',
    '#908e87',
    '#768086',
    '#b8b1a3',
    '#9e8f7d',
  ],
  buildingWalls: [
    '#d6cfc0',
    '#cbc1b0',
    '#ddd7cb',
    '#bdb3a3',
    '#c9c0ad',
    '#c7c2b8',
  ],
  buildingAccent: '#b8b0a1',
  windowGlass: '#294457',
  windowReflection: '#4f758e',
  windowLit: '#f1d491',
  roofUnit: '#a9aaa6',

  bridgeDeckTop: '#4c4f53',
  bridgeDeckSide: '#bcb8ae',
  bridgeGirder: '#c6c2b8',
  bridgeBarrierTop: '#dedacf',
  bridgeBarrierSide: '#b9b4a8',
  bridgePillar: '#cbc7bd',
  steel: '#8e959a',
  signGreen: '#1e7a4c',
  signWhite: '#f4f5ef',

  treeTrunk: '#5d4935',
  treeCanopy: ['#375e2f', '#426b34', '#4e793b', '#5a8341', '#456f37', '#618a46'],
  treeConifer: ['#2c5235', '#365e3f', '#416a46', '#2f5a3c'],
  vehicleColors: [
    '#e9e7e1',
    '#b9bec3',
    '#5d6b7b',
    '#a84034',
    '#3b5a7a',
    '#d2b25a',
    '#44484d',
  ],
  vehicleGlass: '#1f303d',
  vehicleTire: '#1f2125',
  lampPole: '#7d858a',
  lampLight: '#f6e8c0',

  hemiSky: '#d3e7ff',
  hemiGround: '#8d8b70',
  hemiIntensity: 1.35,
  ambient: '#ffffff',
  ambientIntensity: 0.28,
  sun: '#fff2d8',
  sunIntensity: 2.9,
  exposure: 1.02,
  shadowOpacity: 0.34,

  areaLanduse: '#8b8a7c',
  areaPark: '#6f9b56',
  areaWater: '#2f719b',
  groundShadow: '#1a2634',
}

const diorama: ManeuverPalette = {
  background: '#051425',
  skyTop: '#051425',
  skyHorizon: '#051425',
  backdrop: '#051425',
  fog: '#051425',
  daylight: false,
  textured: false,
  terrainEnabled: false,

  grass: '#081a2c',
  grassDry: '#0a2030',
  grassForest: '#0a2334',
  grassPark: '#0a2030',
  grassCampus: '#0b2132',
  soil: '#071829',
  rock: '#0c1e2f',
  sand: '#0c1e2f',
  urban: '#081a2c',
  urbanLight: '#0a1c2e',
  commercial: '#0a1b2c',
  industrial: '#0b1d2f',
  wetland: '#0a2235',
  farmland: '#091c2d',
  pitch: '#0a2030',
  terrainBackdrop: '#051425',
  water: '#0a2a43',
  waterDeep: '#0a2a43',
  waterShore: '#0c304c',

  roadTop: '#40546a',
  roadTopAlt: '#445971',
  roadSide: '#1b2c3d',
  roadUnpaved: '#4b5560',
  roadCurbTop: '#2d4359',
  roadCurbSide: '#142234',
  pathTop: '#33475b',
  railBallast: '#26384a',
  railSleeper: '#1a2939',
  railSteel: '#7d8f9f',
  laneMarking: '#d7e2ef',
  centerMarking: '#d7e2ef',
  crosswalk: '#e4edf7',

  routeTop: '#f2c200',
  routeHighlight: '#ffd84d',
  routeSide: '#a17d00',
  routeGlow: '#f2c200',

  buildingTops: [
    '#2f455c',
    '#334a62',
    '#2c4157',
    '#365068',
    '#2b3f55',
    '#31475e',
  ],
  buildingWalls: [
    '#182b3e',
    '#1b2f43',
    '#172a3c',
    '#1d3247',
    '#152739',
    '#1a2d41',
  ],
  buildingAccent: '#3a526b',
  windowGlass: '#243a50',
  windowReflection: '#34506a',
  windowLit: '#d8b85e',
  roofUnit: '#3a5066',

  bridgeDeckTop: '#40546a',
  bridgeDeckSide: '#1b2c3d',
  bridgeGirder: '#2c4157',
  bridgeBarrierTop: '#50687f',
  bridgeBarrierSide: '#24384c',
  bridgePillar: '#3d556d',
  steel: '#687d92',
  signGreen: '#1f5b4a',
  signWhite: '#d7e2ef',

  treeTrunk: '#1d2d3d',
  treeCanopy: ['#1d3b4f', '#22455a', '#274d63', '#1a3648'],
  treeConifer: ['#183447', '#1d3c50', '#214257'],
  vehicleColors: ['#6f8497', '#52677a', '#8fa2b2', '#3f5367'],
  vehicleGlass: '#132435',
  vehicleTire: '#0f1c2a',
  lampPole: '#4c6075',
  lampLight: '#d8c58a',

  hemiSky: '#bcd4f0',
  hemiGround: '#07111c',
  hemiIntensity: 1.25,
  ambient: '#8fa8c4',
  ambientIntensity: 0.55,
  sun: '#fff4dd',
  sunIntensity: 2.15,
  exposure: 1,
  shadowOpacity: 0.48,

  areaLanduse: '#061729',
  areaPark: '#0a2030',
  areaWater: '#0a2a43',
  groundShadow: '#020a14',
}

export const MANEUVER_3D_PALETTES: Record<ManeuverTheme, ManeuverPalette> = {
  infra,
  diorama,
}

export function resolveManeuverPalette(
  theme: ManeuverTheme | undefined,
): ManeuverPalette {
  return MANEUVER_3D_PALETTES[theme ?? 'infra']
}

/** Paleta histórica del tema oscuro; se conserva por compatibilidad. */
export const MANEUVER_3D_PALETTE = diorama

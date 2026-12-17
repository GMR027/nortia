export const CREDIT_LINKS = [
  { key: 'osm', labelKey: 'osm', href: 'https://www.openstreetmap.org/copyright' },
  {
    key: 'overpass',
    labelKey: 'overpass',
    href: 'https://wiki.openstreetmap.org/wiki/Overpass_API',
  },
  { key: 'openfreemap', labelKey: 'tiles', href: 'https://openfreemap.org/' },
  { key: 'eox', labelKey: 'satellite', href: 'https://s2maps.eu/' },
  {
    key: 'aws',
    labelKey: 'terrain',
    href: 'https://registry.opendata.aws/terrain-tiles/',
  },
  { key: 'valhalla', labelKey: 'valhalla', href: 'https://valhalla.github.io/valhalla/' },
  {
    key: 'nominatim',
    labelKey: 'nominatim',
    href: 'https://nominatim.openstreetmap.org/',
  },
  { key: 'wikipedia', labelKey: 'wikipedia', href: 'https://www.wikipedia.org/' },
  { key: 'piper', labelKey: 'piper', href: 'https://github.com/rhasspy/piper' },
] as const

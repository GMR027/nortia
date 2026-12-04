export const POI_SOURCE_ID = 'nortia-pois'
export const POI_CLUSTER_LAYER_ID = 'nortia-poi-clusters'
export const POI_CLUSTER_COUNT_LAYER_ID = 'nortia-poi-cluster-count'
export const POI_SELECTED_LAYER_ID = 'nortia-poi-selected'
export const POI_POINT_LAYER_ID = 'nortia-poi-points'

/** Clustering agresivo: los grupos se abren a partir del zoom 15. */
export const POI_CLUSTER_OPTIONS = {
  cluster: true,
  clusterRadius: 50,
  clusterMaxZoom: 15,
} as const

export const POI_CLICKABLE_LAYERS = [
  POI_CLUSTER_LAYER_ID,
  POI_POINT_LAYER_ID,
  POI_SELECTED_LAYER_ID,
] as const

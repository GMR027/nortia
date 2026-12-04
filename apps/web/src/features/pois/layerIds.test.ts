import { describe, expect, it } from 'vitest'
import { POI_CLUSTER_OPTIONS } from './layerIds'

describe('clustering de lugares', () => {
  it('agrupa de forma agresiva y abre los grupos al acercarse', () => {
    expect(POI_CLUSTER_OPTIONS).toMatchObject({
      cluster: true,
      clusterRadius: 50,
      clusterMaxZoom: 15,
    })
  })
})

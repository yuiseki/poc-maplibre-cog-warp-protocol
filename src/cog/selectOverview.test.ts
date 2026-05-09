import { describe, expect, it } from 'vitest'

import { selectOverview } from './selectOverview'
import type { CogImageMetadata } from './readCogMetadata'
import type { RasterTransform } from '../geo/rasterTransform'

const DUMMY_TRANSFORM: RasterTransform = {
  originX: 0,
  originY: 0,
  scaleX: 1,
  scaleY: -1,
  interpretation: 'pixel-is-area',
  source: 'model-pixel-scale-tiepoint',
  warning: null,
}

const IMAGES: CogImageMetadata[] = [
  { index: 0, width: 131072, height: 131072, estimatedResolution: [0.3, 0.3], tileWidth: 512, tileHeight: 512, samplesPerPixel: 3, rasterTransform: DUMMY_TRANSFORM },
  { index: 4, width: 16384, height: 16384, estimatedResolution: [2.4, 2.4], tileWidth: 512, tileHeight: 512, samplesPerPixel: 3, rasterTransform: DUMMY_TRANSFORM },
  { index: 6, width: 4096, height: 4096, estimatedResolution: [9.6, 9.6], tileWidth: 512, tileHeight: 512, samplesPerPixel: 3, rasterTransform: DUMMY_TRANSFORM },
  { index: 7, width: 2048, height: 2048, estimatedResolution: [19.2, 19.2], tileWidth: 512, tileHeight: 512, samplesPerPixel: 3, rasterTransform: DUMMY_TRANSFORM },
]

describe('selectOverview', () => {
  it('chooses the closest overview for the target source resolution', () => {
    expect(selectOverview(IMAGES, 18.7).index).toBe(7)
    expect(selectOverview(IMAGES, 10.4).index).toBe(6)
    expect(selectOverview(IMAGES, 0.35).index).toBe(0)
  })
})

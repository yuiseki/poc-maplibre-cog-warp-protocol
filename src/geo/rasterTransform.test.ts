import { describe, expect, it } from 'vitest'

import {
  createOverviewRasterTransform,
  createRasterTransform,
  pixelToWorld,
  worldToPixel,
} from './rasterTransform'

describe('rasterTransform', () => {
  it('supports round-tripping with ModelPixelScale and ModelTiepoint', () => {
    const transform = createRasterTransform(
      {
        getValue(tag: string) {
          if (tag === 'ModelPixelScale') return [30, 30, 0]
          if (tag === 'ModelTiepoint') return [0, 0, 0, 369313.2, 611448, 0]
          return undefined
        },
      },
      { GTRasterTypeGeoKey: 1 },
    )

    const world = pixelToWorld(transform, 123.5, 456.25)
    const pixel = worldToPixel(transform, world.x, world.y)

    expect(pixel.col).toBeCloseTo(123.5)
    expect(pixel.row).toBeCloseTo(456.25)
  })

  it('supports round-tripping with north-up ModelTransformation', () => {
    const transform = createRasterTransform(
      {
        getValue(tag: string) {
          if (tag === 'ModelTransformation') {
            return [
              0.3, 0, 0, 369313.2,
              0, -0.3, 0, 611448,
              0, 0, 1, 0,
              0, 0, 0, 1,
            ]
          }
          return undefined
        },
      },
      { GTRasterTypeGeoKey: 1 },
    )

    const world = pixelToWorld(transform, 42.75, 108.5)
    const pixel = worldToPixel(transform, world.x, world.y)

    expect(pixel.col).toBeCloseTo(42.75)
    expect(pixel.row).toBeCloseTo(108.5)
  })

  it('scales a base transform for an overview image', () => {
    const baseTransform = createRasterTransform(
      {
        getValue(tag: string) {
          if (tag === 'ModelPixelScale') return [0.3, 0.3, 0]
          if (tag === 'ModelTiepoint') return [0, 0, 0, 369313.2, 611448, 0]
          return undefined
        },
      },
      { GTRasterTypeGeoKey: 1 },
    )

    const overviewTransform = createOverviewRasterTransform(baseTransform, 131072, 131072, 2048, 2048)

    expect(overviewTransform.scaleX).toBeCloseTo(19.2)
    expect(overviewTransform.scaleY).toBeCloseTo(-19.2)
    expect(pixelToWorld(overviewTransform, 0, 0)).toEqual(pixelToWorld(baseTransform, 0, 0))
  })
})

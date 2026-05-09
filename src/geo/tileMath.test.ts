import { describe, expect, it } from 'vitest'

import { densifyBboxEdges, parseTilePath, tileBbox3857, tileCoordinateFromLngLat } from './tileMath'

describe('tileMath', () => {
  it('computes the world bbox for z0/x0/y0', () => {
    const bbox = tileBbox3857(0, 0, 0)

    expect(bbox.minX).toBeCloseTo(-20037508.342789244)
    expect(bbox.minY).toBeCloseTo(-20037508.342789244)
    expect(bbox.maxX).toBeCloseTo(20037508.342789244)
    expect(bbox.maxY).toBeCloseTo(20037508.342789244)
  })

  it('parses z/x/y from the custom protocol pathname', () => {
    expect(parseTilePath('/13/7248/3369.png')).toEqual({
      z: 13,
      x: 7248,
      y: 3369,
    })
  })

  it('computes a tile coordinate from lon/lat at a fixed zoom', () => {
    expect(tileCoordinateFromLngLat(-4.002, 5.353, 13)).toEqual({
      z: 13,
      x: 4004,
      y: 3974,
    })
  })

  it('densifies all four edges of a bbox', () => {
    const points = densifyBboxEdges({ minX: 0, minY: 0, maxX: 8, maxY: 4 }, 2)
    expect(points).toContainEqual([0, 0])
    expect(points).toContainEqual([4, 0])
    expect(points).toContainEqual([8, 4])
    expect(points.length).toBe(12)
  })
})

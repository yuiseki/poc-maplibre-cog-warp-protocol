const WEB_MERCATOR_HALF_WORLD = 20037508.342789244

export type TileCoordinate = {
  z: number
  x: number
  y: number
}

export type Bbox = {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function tileBbox3857(z: number, x: number, y: number): Bbox {
  const tilesPerAxis = 2 ** z
  const tileSpan = (WEB_MERCATOR_HALF_WORLD * 2) / tilesPerAxis
  const minX = -WEB_MERCATOR_HALF_WORLD + x * tileSpan
  const maxX = minX + tileSpan
  const maxY = WEB_MERCATOR_HALF_WORLD - y * tileSpan
  const minY = maxY - tileSpan

  return { minX, minY, maxX, maxY }
}

export function formatBbox(bbox: Bbox): string {
  return `${bbox.minX.toFixed(2)}, ${bbox.minY.toFixed(2)}, ${bbox.maxX.toFixed(2)}, ${bbox.maxY.toFixed(2)}`
}

export function parseTilePath(pathname: string): TileCoordinate {
  const match = pathname.match(/\/(\d+)\/(\d+)\/(\d+)\.(?:png|jpg|jpeg|webp)$/i)

  if (!match) {
    throw new Error(`Invalid tile pathname: ${pathname}`)
  }

  return {
    z: Number(match[1]),
    x: Number(match[2]),
    y: Number(match[3]),
  }
}

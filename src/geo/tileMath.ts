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

export function mercatorToLonLat(x: number, y: number): [number, number] {
  const lon = (x / WEB_MERCATOR_HALF_WORLD) * 180
  const lat = (Math.atan(Math.sinh((y / WEB_MERCATOR_HALF_WORLD) * Math.PI)) * 180) / Math.PI
  return [lon, lat]
}

export function tileBboxLonLat(z: number, x: number, y: number): Bbox {
  const bbox = tileBbox3857(z, x, y)
  const [minLon, minLat] = mercatorToLonLat(bbox.minX, bbox.minY)
  const [maxLon, maxLat] = mercatorToLonLat(bbox.maxX, bbox.maxY)
  return {
    minX: minLon,
    minY: minLat,
    maxX: maxLon,
    maxY: maxLat,
  }
}

export function tileCoordinateFromLngLat(lon: number, lat: number, zoom: number): TileCoordinate {
  const tilesPerAxis = 2 ** zoom
  const x = Math.floor(((lon + 180) / 360) * tilesPerAxis)
  const latRadians = (lat * Math.PI) / 180
  const y = Math.floor(
    ((1 - Math.log(Math.tan(latRadians) + 1 / Math.cos(latRadians)) / Math.PI) / 2) * tilesPerAxis,
  )

  return {
    z: zoom,
    x,
    y,
  }
}

export function densifyBboxEdges(bbox: Bbox, segmentsPerEdge = 8): Array<[number, number]> {
  const points: Array<[number, number]> = []

  for (let index = 0; index <= segmentsPerEdge; index += 1) {
    const t = index / segmentsPerEdge
    const x = bbox.minX + (bbox.maxX - bbox.minX) * t
    const y = bbox.minY + (bbox.maxY - bbox.minY) * t

    points.push([x, bbox.minY])
    points.push([x, bbox.maxY])
    points.push([bbox.minX, y])
    points.push([bbox.maxX, y])
  }

  return points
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

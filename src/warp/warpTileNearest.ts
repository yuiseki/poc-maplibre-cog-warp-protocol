import type { GeoTIFFImage } from 'geotiff'

import { readCogMetadata, getCogTiff } from '../cog/readCogMetadata'
import { selectOverview, selectPrimaryImageStack } from '../cog/selectOverview'
import { projectLonLatToSource } from '../geo/projection'
import { type RasterTransform, worldToPixel } from '../geo/rasterTransform'
import {
  densifyBboxEdges,
  mercatorToLonLat,
  tileBbox3857,
  tileBboxLonLat,
  type Bbox,
  type TileCoordinate,
} from '../geo/tileMath'

export type WarpPlan = {
  tile: TileCoordinate
  targetTileBbox3857: Bbox
  targetTileBboxLonLat: Bbox
  sourceProjection: string | null
  sourceProjectedBbox: Bbox
  sourceWindow: [number, number, number, number]
  sourceWindowSize: {
    width: number
    height: number
  }
  selectedOverviewIndex: number
  selectedOverviewResolution: [number, number]
  targetResolutionInSourceUnits: number
  sourceBaseResolution: [number, number]
  overviewResolutions: Array<{
    index: number
    resolution: [number, number]
  }>
  validPixelCount: number
  nonTransparentPixelCount: number
}

function clampWindow(window: [number, number, number, number], image: GeoTIFFImage): [number, number, number, number] {
  const width = image.getWidth()
  const height = image.getHeight()

  const minX = Math.max(0, Math.min(width - 1, window[0]))
  const minY = Math.max(0, Math.min(height - 1, window[1]))
  const maxX = Math.max(minX + 1, Math.min(width, window[2]))
  const maxY = Math.max(minY + 1, Math.min(height, window[3]))

  return [minX, minY, maxX, maxY]
}

function sourceBboxToWindow(
  sourceBbox: Bbox,
  image: GeoTIFFImage,
  transform: RasterTransform,
  padding = 2,
): [number, number, number, number] {
  const topLeft = worldToPixel(transform, sourceBbox.minX, sourceBbox.maxY)
  const bottomRight = worldToPixel(transform, sourceBbox.maxX, sourceBbox.minY)

  const minX = Math.floor(Math.min(topLeft.col, bottomRight.col)) - padding
  const maxX = Math.ceil(Math.max(topLeft.col, bottomRight.col)) + padding
  const minY = Math.floor(Math.min(topLeft.row, bottomRight.row)) - padding
  const maxY = Math.ceil(Math.max(topLeft.row, bottomRight.row)) + padding

  return clampWindow([minX, minY, maxX, maxY], image)
}

function projectLonLatPointsToSource(
  points: Array<[number, number]>,
  sourceProjection: Parameters<typeof projectLonLatToSource>[1],
): Array<[number, number]> {
  return points
    .map((point) => {
      try {
        return projectLonLatToSource(point, sourceProjection)
      } catch {
        return null
      }
    })
    .filter((value): value is [number, number] => value !== null && Number.isFinite(value[0]) && Number.isFinite(value[1]))
}

function createEnvelope(points: Array<[number, number]>): Bbox {
  return {
    minX: Math.min(...points.map(([x]) => x)),
    minY: Math.min(...points.map(([, y]) => y)),
    maxX: Math.max(...points.map(([x]) => x)),
    maxY: Math.max(...points.map(([, y]) => y)),
  }
}

function sampleInterleavedNearest(
  source: Uint8Array | Uint8ClampedArray | Uint16Array,
  sourceWidth: number,
  sourceHeight: number,
  sampleCount: number,
  col: number,
  row: number,
): { rgba: [number, number, number, number]; valid: boolean } {
  if (col < 0 || row < 0 || col >= sourceWidth || row >= sourceHeight) {
    return { rgba: [0, 0, 0, 0], valid: false }
  }

  const offset = (row * sourceWidth + col) * sampleCount
  const r = Number(source[offset] ?? 0)
  const g = sampleCount > 1 ? Number(source[offset + 1] ?? r) : r
  const b = sampleCount > 2 ? Number(source[offset + 2] ?? g) : g
  const a = sampleCount > 3 ? Number(source[offset + 3] ?? 255) : 255

  return { rgba: [r, g, b, a], valid: true }
}

function clampByte(value: number): number {
  if (!Number.isFinite(value)) return 0
  if (value <= 0) return 0
  if (value >= 255) return 255
  return Math.round(value)
}

function sourcePixelToNearestIndex(value: number): number {
  return Math.round(value - 0.5)
}

async function renderInterleavedRgbaPng(
  rgbaLike: Uint8Array | Uint8ClampedArray | Uint16Array,
  tileSize: number,
  samplesPerPixel: number,
): Promise<ArrayBuffer> {
  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(tileSize, tileSize)
      : Object.assign(document.createElement('canvas'), { width: tileSize, height: tileSize })
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('2D canvas context is unavailable')
  }

  const imageData = context.createImageData(tileSize, tileSize)
  const source = rgbaLike instanceof Uint8ClampedArray ? rgbaLike : Uint8ClampedArray.from(rgbaLike as ArrayLike<number>)

  for (let index = 0, pixel = 0; pixel < tileSize * tileSize; pixel += 1) {
    const offset = pixel * 4
    const r = source[index] ?? 0
    const g = samplesPerPixel > 1 ? source[index + 1] ?? r : r
    const b = samplesPerPixel > 2 ? source[index + 2] ?? g : g
    const a = samplesPerPixel > 3 ? source[index + 3] ?? 255 : 255

    imageData.data[offset] = r
    imageData.data[offset + 1] = g
    imageData.data[offset + 2] = b
    imageData.data[offset + 3] = a
    index += samplesPerPixel
  }

  context.putImageData(imageData, 0, 0)

  if ('convertToBlob' in canvas) {
    const blob = await canvas.convertToBlob({ type: 'image/png' })
    return await blob.arrayBuffer()
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    ;(canvas as HTMLCanvasElement).toBlob((value) => {
      if (value) {
        resolve(value)
        return
      }

      reject(new Error('Failed to encode warped tile PNG'))
    }, 'image/png')
  })

  return await blob.arrayBuffer()
}

export async function warpTileNearest(
  cogUrl: string,
  tile: TileCoordinate,
  tileSize = 256,
): Promise<{ pngData: ArrayBuffer; plan: WarpPlan }> {
  const metadata = await readCogMetadata(cogUrl)

  if (!metadata.sourceProjection.proj4) {
    throw new Error(`Unable to derive source projection for ${cogUrl}`)
  }

  const targetTileBbox3857 = tileBbox3857(tile.z, tile.x, tile.y)
  const targetTileBboxLonLat = tileBboxLonLat(tile.z, tile.x, tile.y)
  const densifiedTargetPoints = densifyBboxEdges(targetTileBboxLonLat, 8)
  const projectedPoints = projectLonLatPointsToSource(densifiedTargetPoints, metadata.sourceProjection)
  if (projectedPoints.length === 0) {
    throw new Error('Failed to project any target tile edge points into the source CRS')
  }
  const sourceProjectedBbox = createEnvelope(projectedPoints)

  const targetResolutionInSourceUnits = Math.max(
    (sourceProjectedBbox.maxX - sourceProjectedBbox.minX) / tileSize,
    (sourceProjectedBbox.maxY - sourceProjectedBbox.minY) / tileSize,
  )
  const primaryImages = selectPrimaryImageStack(metadata.images)
  const selectedOverview = selectOverview(primaryImages, targetResolutionInSourceUnits)
  const tiff = await getCogTiff(cogUrl)
  const image = await tiff.getImage(selectedOverview.index)
  const sourceWindow = sourceBboxToWindow(
    sourceProjectedBbox,
    image,
    metadata.images[selectedOverview.index].rasterTransform,
    4,
  )
  const sampleCount = Math.min(Math.max(selectedOverview.samplesPerPixel, 1), 4)
  const samples = Array.from({ length: sampleCount }, (_, index) => index)
  const data = (await image.readRasters({
    window: sourceWindow,
    interleave: true,
    samples,
    fillValue: 0,
  })) as Uint8Array | Uint8ClampedArray | Uint16Array
  const output = new Uint8ClampedArray(tileSize * tileSize * 4)
  const sourceWindowWidth = sourceWindow[2] - sourceWindow[0]
  const sourceWindowHeight = sourceWindow[3] - sourceWindow[1]
  const targetResolution3857 = [
    (targetTileBbox3857.maxX - targetTileBbox3857.minX) / tileSize,
    (targetTileBbox3857.maxY - targetTileBbox3857.minY) / tileSize,
  ] as [number, number]
  let validPixelCount = 0
  let nonTransparentPixelCount = 0

  for (let row = 0; row < tileSize; row += 1) {
    for (let col = 0; col < tileSize; col += 1) {
      const worldX = targetTileBbox3857.minX + (col + 0.5) * targetResolution3857[0]
      const worldY = targetTileBbox3857.maxY - (row + 0.5) * targetResolution3857[1]
      const [lon, lat] = mercatorToLonLat(worldX, worldY)
      let sourceX = 0
      let sourceY = 0
      try {
        ;[sourceX, sourceY] = projectLonLatToSource([lon, lat], metadata.sourceProjection)
      } catch {
        continue
      }
      const sourcePixel = worldToPixel(metadata.images[selectedOverview.index].rasterTransform, sourceX, sourceY)
      const sourceCol = sourcePixelToNearestIndex(sourcePixel.col) - sourceWindow[0]
      const sourceRow = sourcePixelToNearestIndex(sourcePixel.row) - sourceWindow[1]
      const sampled = sampleInterleavedNearest(data, sourceWindowWidth, sourceWindowHeight, sampleCount, sourceCol, sourceRow)
      const outputOffset = (row * tileSize + col) * 4

      output[outputOffset] = clampByte(sampled.rgba[0])
      output[outputOffset + 1] = clampByte(sampled.rgba[1])
      output[outputOffset + 2] = clampByte(sampled.rgba[2])
      output[outputOffset + 3] = clampByte(sampled.rgba[3])

      if (sampled.valid) {
        validPixelCount += 1
      }
      if (sampled.rgba[3] > 0) {
        nonTransparentPixelCount += 1
      }
    }
  }

  const sourceBaseResolution: [number, number] = [
    Math.abs(metadata.baseResolution[0]),
    Math.abs(metadata.baseResolution[1]),
  ]
  const overviewResolutions = metadata.images.map((entry) => ({
    index: entry.index,
    resolution: entry.estimatedResolution,
  }))

  const plan: WarpPlan = {
    tile,
    targetTileBbox3857,
    targetTileBboxLonLat,
    sourceProjection: metadata.sourceProjection.proj4,
    sourceProjectedBbox,
    sourceWindow,
    sourceWindowSize: {
      width: sourceWindowWidth,
      height: sourceWindowHeight,
    },
    selectedOverviewIndex: selectedOverview.index,
    selectedOverviewResolution: selectedOverview.estimatedResolution,
    targetResolutionInSourceUnits,
    sourceBaseResolution,
    overviewResolutions,
    validPixelCount,
    nonTransparentPixelCount,
  }

  console.log('[cogwarp] warp-nearest metrics', {
    cogUrl,
    tile,
    targetResolutionInSourceUnits,
    sourceBaseResolution,
    overviewResolutions,
    selectedOverviewIndex: selectedOverview.index,
    selectedOverviewResolution: selectedOverview.estimatedResolution,
    sourceWindow,
    sourceWindowSize: plan.sourceWindowSize,
    validPixelCount,
    nonTransparentPixelCount,
  })

  return {
    pngData: await renderInterleavedRgbaPng(output, tileSize, 4),
    plan,
  }
}

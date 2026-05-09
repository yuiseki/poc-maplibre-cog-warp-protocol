import type { GeoTIFFImage } from 'geotiff'

import { readCogMetadata, getCogTiff } from '../cog/readCogMetadata'
import { selectOverview } from '../cog/selectOverview'
import { projectLonLatToSource } from '../geo/projection'
import { tileBbox3857, tileBboxLonLat, type Bbox, type TileCoordinate } from '../geo/tileMath'

export type WarpPlan = {
  tile: TileCoordinate
  targetTileBbox3857: Bbox
  targetTileBboxLonLat: Bbox
  sourceProjection: string | null
  sourceProjectedBbox: Bbox
  sourceWindow: [number, number, number, number]
  selectedOverviewIndex: number
  selectedOverviewResolution: [number, number]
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
  datasetBbox: [number, number, number, number],
): [number, number, number, number] {
  const width = image.getWidth()
  const height = image.getHeight()

  const minX = Math.floor(((sourceBbox.minX - datasetBbox[0]) / (datasetBbox[2] - datasetBbox[0])) * width)
  const maxX = Math.ceil(((sourceBbox.maxX - datasetBbox[0]) / (datasetBbox[2] - datasetBbox[0])) * width)
  const minY = Math.floor(((datasetBbox[3] - sourceBbox.maxY) / (datasetBbox[3] - datasetBbox[1])) * height)
  const maxY = Math.ceil(((datasetBbox[3] - sourceBbox.minY) / (datasetBbox[3] - datasetBbox[1])) * height)

  return clampWindow([minX, minY, maxX, maxY], image)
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
  const targetCorners = [
    [targetTileBboxLonLat.minX, targetTileBboxLonLat.minY],
    [targetTileBboxLonLat.minX, targetTileBboxLonLat.maxY],
    [targetTileBboxLonLat.maxX, targetTileBboxLonLat.minY],
    [targetTileBboxLonLat.maxX, targetTileBboxLonLat.maxY],
  ] as Array<[number, number]>

  const projectedCorners = targetCorners.map((corner) =>
    projectLonLatToSource(corner, metadata.sourceProjection),
  )

  const sourceProjectedBbox: Bbox = {
    minX: Math.min(...projectedCorners.map(([x]) => x)),
    minY: Math.min(...projectedCorners.map(([, y]) => y)),
    maxX: Math.max(...projectedCorners.map(([x]) => x)),
    maxY: Math.max(...projectedCorners.map(([, y]) => y)),
  }

  const targetResolutionInSourceUnits = Math.max(
    (sourceProjectedBbox.maxX - sourceProjectedBbox.minX) / tileSize,
    (sourceProjectedBbox.maxY - sourceProjectedBbox.minY) / tileSize,
  )
  const selectedOverview = selectOverview(metadata.images, targetResolutionInSourceUnits)
  const tiff = await getCogTiff(cogUrl)
  const image = await tiff.getImage(selectedOverview.index)
  const sourceWindow = sourceBboxToWindow(sourceProjectedBbox, image, metadata.baseBoundingBox)
  const sampleCount = Math.min(Math.max(selectedOverview.samplesPerPixel, 1), 4)
  const samples = Array.from({ length: sampleCount }, (_, index) => index)
  const data = (await image.readRasters({
    window: sourceWindow,
    width: tileSize,
    height: tileSize,
    interleave: true,
    samples,
    fillValue: 0,
  })) as Uint8Array | Uint8ClampedArray | Uint16Array

  const plan: WarpPlan = {
    tile,
    targetTileBbox3857,
    targetTileBboxLonLat,
    sourceProjection: metadata.sourceProjection.proj4,
    sourceProjectedBbox,
    sourceWindow,
    selectedOverviewIndex: selectedOverview.index,
    selectedOverviewResolution: selectedOverview.estimatedResolution,
  }

  return {
    pngData: await renderInterleavedRgbaPng(data, tileSize, sampleCount),
    plan,
  }
}

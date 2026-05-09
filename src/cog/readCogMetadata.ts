import { fromUrl, type GeoTIFF, type GeoTIFFImage } from 'geotiff'

import { deriveSourceProjection, type SourceProjection } from '../geo/projection'
import {
  createOverviewRasterTransform,
  createRasterTransform,
  type RasterTransform,
} from '../geo/rasterTransform'

export type CogImageMetadata = {
  index: number
  width: number
  height: number
  estimatedResolution: [number, number]
  tileWidth: number | null
  tileHeight: number | null
  samplesPerPixel: number
  rasterTransform: RasterTransform
}

export type CogMetadata = {
  url: string
  imageCount: number
  baseBoundingBox: [number, number, number, number]
  baseOrigin: [number, number]
  baseResolution: [number, number]
  geoKeys: Record<string, unknown>
  sourceProjection: SourceProjection
  rasterTransform: RasterTransform
  rasterWarnings: string[]
  images: CogImageMetadata[]
}

const tiffCache = new Map<string, Promise<GeoTIFF>>()
const metadataCache = new Map<string, Promise<CogMetadata>>()

export async function getCogTiff(url: string): Promise<GeoTIFF> {
  const cached = tiffCache.get(url)
  if (cached) {
    return await cached
  }

  const promise = fromUrl(url)
  tiffCache.set(url, promise)
  return await promise
}

function estimateOverviewResolution(
  baseResolution: [number, number],
  baseImage: GeoTIFFImage,
  image: GeoTIFFImage,
): [number, number] {
  const xScale = baseImage.getWidth() / image.getWidth()
  const yScale = baseImage.getHeight() / image.getHeight()
  return [Math.abs(baseResolution[0]) * xScale, Math.abs(baseResolution[1]) * yScale]
}

export async function readCogMetadata(url: string): Promise<CogMetadata> {
  const cached = metadataCache.get(url)
  if (cached) {
    return await cached
  }

  const promise = (async () => {
    const tiff = await getCogTiff(url)
    const imageCount = await tiff.getImageCount()
    const baseImage = await tiff.getImage(0)
    const baseBoundingBox = baseImage.getBoundingBox() as [number, number, number, number]
    const baseOrigin = baseImage.getOrigin() as [number, number]
    const baseResolution = baseImage.getResolution().slice(0, 2) as [number, number]
    const geoKeys = baseImage.getGeoKeys() as Record<string, unknown>
    const sourceProjection = deriveSourceProjection(geoKeys)
    const rasterTransform = createRasterTransform(baseImage.fileDirectory, geoKeys)
    const rasterWarnings = [rasterTransform.warning].filter((value): value is string => value !== null)

    const images: CogImageMetadata[] = []

    for (let index = 0; index < imageCount; index += 1) {
      const image = await tiff.getImage(index)
      const overviewTransform =
        index === 0
          ? rasterTransform
          : createOverviewRasterTransform(
              rasterTransform,
              baseImage.getWidth(),
              baseImage.getHeight(),
              image.getWidth(),
              image.getHeight(),
            )
      images.push({
        index,
        width: image.getWidth(),
        height: image.getHeight(),
        estimatedResolution: estimateOverviewResolution(baseResolution, baseImage, image),
        tileWidth: Number(image.fileDirectory.getValue('TileWidth') ?? 0) || null,
        tileHeight: Number(image.fileDirectory.getValue('TileLength') ?? 0) || null,
        samplesPerPixel: Number(image.fileDirectory.getValue('SamplesPerPixel') ?? 0) || 0,
        rasterTransform: overviewTransform,
      })
    }

    return {
      url,
      imageCount,
      baseBoundingBox,
      baseOrigin,
      baseResolution,
      geoKeys,
      sourceProjection,
      rasterTransform,
      rasterWarnings,
      images,
    }
  })()

  metadataCache.set(url, promise)
  return await promise
}

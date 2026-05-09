export type RasterSpaceInterpretation = 'pixel-is-area' | 'pixel-is-point' | 'unknown'

export type RasterTransform = {
  originX: number
  originY: number
  scaleX: number
  scaleY: number
  interpretation: RasterSpaceInterpretation
  source: 'model-pixel-scale-tiepoint' | 'model-transformation'
  warning: string | null
}

export type PixelCoordinate = {
  col: number
  row: number
}

export type WorldCoordinate = {
  x: number
  y: number
}

type FileDirectoryLike = {
  getValue?: ((tag: any) => unknown) | undefined
}

type GeoKeysLike = Record<string, unknown>

function getTag(directory: FileDirectoryLike, key: string): unknown {
  return directory.getValue ? directory.getValue(key) : undefined
}

function toNumberArray(value: unknown): number[] | null {
  if (!Array.isArray(value) && !(value instanceof Float64Array) && !(value instanceof Float32Array)) {
    return null
  }

  return Array.from(value as ArrayLike<number>).map((item) => Number(item))
}

function deriveRasterInterpretation(geoKeys: GeoKeysLike): RasterSpaceInterpretation {
  const raw = geoKeys.GTRasterTypeGeoKey
  if (raw === 1) return 'pixel-is-area'
  if (raw === 2) return 'pixel-is-point'
  return 'unknown'
}

function fromModelTransformation(
  matrix: number[],
  interpretation: RasterSpaceInterpretation,
): RasterTransform {
  const [m0, m1, _m2, m3, m4, m5, _m6, m7] = matrix
  const hasRotation = Math.abs(m1) > 1e-12 || Math.abs(m4) > 1e-12

  return {
    originX: m3,
    originY: m7,
    scaleX: m0,
    scaleY: m5,
    interpretation,
    source: 'model-transformation',
    warning: hasRotation
      ? 'ModelTransformationTag includes rotation/shear; current PoC assumes north-up affine terms only.'
      : null,
  }
}

function fromPixelScaleTiepoint(
  pixelScale: number[],
  tiepoint: number[],
  interpretation: RasterSpaceInterpretation,
): RasterTransform {
  const scaleX = Number(pixelScale[0])
  const scaleY = Number(pixelScale[1]) * -1
  const tiepointX = Number(tiepoint[0] ?? 0)
  const tiepointY = Number(tiepoint[1] ?? 0)
  const worldX = Number(tiepoint[3] ?? 0)
  const worldY = Number(tiepoint[4] ?? 0)

  return {
    originX: worldX - tiepointX * scaleX,
    originY: worldY - tiepointY * scaleY,
    scaleX,
    scaleY,
    interpretation,
    source: 'model-pixel-scale-tiepoint',
    warning:
      interpretation === 'pixel-is-point'
        ? 'PixelIsPoint is not adjusted yet; current PoC treats tiepoints like PixelIsArea.'
        : null,
  }
}

export function createRasterTransform(
  directory: FileDirectoryLike,
  geoKeys: GeoKeysLike,
): RasterTransform {
  const interpretation = deriveRasterInterpretation(geoKeys)
  const modelTransformation = toNumberArray(getTag(directory, 'ModelTransformation'))
  if (modelTransformation && modelTransformation.length >= 16) {
    return fromModelTransformation(modelTransformation, interpretation)
  }

  const modelPixelScale = toNumberArray(getTag(directory, 'ModelPixelScale'))
  const modelTiepoint = toNumberArray(getTag(directory, 'ModelTiepoint'))

  if (modelPixelScale && modelTiepoint && modelPixelScale.length >= 2 && modelTiepoint.length >= 6) {
    return fromPixelScaleTiepoint(modelPixelScale, modelTiepoint, interpretation)
  }

  throw new Error('No supported raster georeferencing tags found (ModelPixelScale/Tiepoint or ModelTransformation).')
}

export function pixelToWorld(transform: RasterTransform, col: number, row: number): WorldCoordinate {
  return {
    x: transform.originX + col * transform.scaleX,
    y: transform.originY + row * transform.scaleY,
  }
}

export function worldToPixel(transform: RasterTransform, x: number, y: number): PixelCoordinate {
  return {
    col: (x - transform.originX) / transform.scaleX,
    row: (y - transform.originY) / transform.scaleY,
  }
}

export function createOverviewRasterTransform(
  baseTransform: RasterTransform,
  baseWidth: number,
  baseHeight: number,
  overviewWidth: number,
  overviewHeight: number,
): RasterTransform {
  const scaleFactorX = baseWidth / overviewWidth
  const scaleFactorY = baseHeight / overviewHeight

  return {
    ...baseTransform,
    scaleX: baseTransform.scaleX * scaleFactorX,
    scaleY: baseTransform.scaleY * scaleFactorY,
  }
}

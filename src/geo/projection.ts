import proj4 from 'proj4'
import geokeysToProj4 from 'geotiff-geokeys-to-proj4'

export type SourceProjection = {
  proj4: string | null
  isGeographic: boolean
  epsgCode: number | null
  shouldConvertCoordinates: boolean
  coordinatesUnits: string | null
  errors: string[]
}

type GeoKeysLike = Record<string, unknown>

export function deriveSourceProjection(geoKeys: GeoKeysLike): SourceProjection {
  try {
    const result = geokeysToProj4.toProj4(geoKeys as never)
    const epsgCode = typeof geoKeys.ProjectedCSTypeGeoKey === 'number'
      ? geoKeys.ProjectedCSTypeGeoKey
      : typeof geoKeys.GeographicTypeGeoKey === 'number'
        ? geoKeys.GeographicTypeGeoKey
        : null

    return {
      proj4: result.proj4 ?? null,
      isGeographic: Boolean(result.isGCS),
      epsgCode,
      shouldConvertCoordinates: Boolean(result.shouldConvertCoordinates),
      coordinatesUnits: typeof result.coordinatesUnits === 'string' ? result.coordinatesUnits : null,
      errors: Object.keys(result.errors ?? {}),
    }
  } catch (error) {
    return {
      proj4: null,
      isGeographic: false,
      epsgCode: null,
      shouldConvertCoordinates: false,
      coordinatesUnits: null,
      errors: [error instanceof Error ? error.message : String(error)],
    }
  }
}

export function projectLonLatToSource(
  lonLat: [number, number],
  sourceProjection: SourceProjection,
): [number, number] {
  if (!sourceProjection.proj4) {
    throw new Error('Source projection is unavailable')
  }

  return proj4('EPSG:4326', sourceProjection.proj4, lonLat) as [number, number]
}

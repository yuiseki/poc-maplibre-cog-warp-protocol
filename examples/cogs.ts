export type ExampleCog = {
  id: string
  label: string
  description: string
  cogUrl: string
  center: [number, number]
  zoom: number
  expected: 'works-without-reprojection' | 'fails-without-reprojection'
}

export const EXAMPLE_COGS: ExampleCog[] = [
  {
    id: 'abidjan-oam-utm32630',
    label: 'Abidjan (OpenAerialMap, Maxar 2019, EPSG:32630)',
    description: 'UTM COG that failed with @geomatico/maplibre-cog-protocol because it is not GoogleMapsCompatible.',
    cogUrl: 'https://oin-hotosm-temp.s3.amazonaws.com/5ea338e5c70abb0005869e8e/0/5ea338e5c70abb0005869e8f.tif',
    center: [-4.002, 5.353],
    zoom: 13,
    expected: 'fails-without-reprojection',
  },
  {
    id: 'guinea-oam-utm32628',
    label: 'Guinea (OpenAerialMap, EPSG:32628)',
    description: 'Another UTM COG from OpenAerialMap that should require client-side reprojection to render correctly.',
    cogUrl: 'https://oin-hotosm-temp.s3.us-east-1.amazonaws.com/690585b76415e43597ffd7ea/0/690585b76415e43597ffd7eb.tif',
    center: [-13.212166, 8.448803],
    zoom: 13,
    expected: 'fails-without-reprojection',
  },
  {
    id: 'geomatico-googlemapscompatible',
    label: 'Geomatico sample (EPSG:3857, control)',
    description: 'Known-working control sample that is already GoogleMapsCompatible.',
    cogUrl: 'https://labs.geomatico.es/maplibre-cog-protocol/data/image.tif',
    center: [1.8333, 41.5939],
    zoom: 13,
    expected: 'works-without-reprojection',
  },
]

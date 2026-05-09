# poc-maplibre-cog-warp-protocol

`poc-maplibre-cog-warp-protocol` explores whether MapLibre GL JS can display non-GoogleMapsCompatible COGs, especially UTM-projected COGs, by doing raster reprojection and resampling in the browser with `addProtocol`.

## Why this PoC exists

`@geomatico/maplibre-cog-protocol` is useful when a COG is already compatible with GoogleMapsCompatible tiling assumptions, such as EPSG:3857 or EPSG:4326.

That is not enough for many real-world Cloud Optimized GeoTIFFs:

- OpenAerialMap imagery is often published in UTM CRSs such as `EPSG:32630` or `EPSG:32628`
- A plain client-side COG protocol without reprojection cannot place those rasters correctly on a Web Mercator map

This PoC asks a narrower question:

> Can a browser-side raster warp runtime read a COG, inspect its CRS, reproject a requested Web Mercator tile back into the source CRS, resample pixels, and return a raster tile through `MapLibre GL JS addProtocol`?

## Difference from `@geomatico/maplibre-cog-protocol`

`@geomatico/maplibre-cog-protocol`

- reads COGs directly in the browser
- avoids a tile server for already compatible rasters
- does **not** do arbitrary CRS reprojection / resampling

This PoC

- also uses a custom protocol inside MapLibre
- explicitly targets **non-GoogleMapsCompatible** COGs
- treats browser-side reprojection / resampling as the core technical problem

## Scope and non-goals

This is not trying to replace `rio-tiler`, GDAL, or a FaaS raster backend in one step.

Current priorities:

1. prove `cogwarp://` can feed generated raster tiles into MapLibre
2. inspect real failing UTM COG metadata in-browser
3. establish the z/x/y -> source CRS -> source pixel window -> overview selection flow
4. attempt a nearest-neighbor single-tile warp for one real UTM COG with per-pixel inverse mapping

Not in scope yet:

- bilinear / cubic resampling
- nodata handling
- mosaics
- STAC integration
- low zoom optimization
- production-grade worker scheduling
- complete rio-tiler feature parity

## Current status

Current implemented milestones:

- Vite + TypeScript + MapLibre GL JS app boots
- `cogwarp://` protocol is registered with `addProtocol`
- the custom protocol returns a generated PNG tile
- MapLibre renders that raster source successfully
- `geotiff.js` metadata inspection is wired for real example COGs
- `warp-nearest` performs a first browser-side single-tile warp attempt using:
  - source CRS detection
  - target EPSG:3857 tile bbox
  - densified tile-edge reprojection into source CRS
  - overview selection
  - source window estimation
  - per-target-pixel inverse mapping and nearest-neighbor sampling

This is still intentionally a PoC. The current warp is a minimal per-pixel inverse mapping, not a full GDAL-grade reprojection kernel.

## Example COGs

The PoC starts from real COGs that previously failed under a reprojection-free client-side protocol:

- Abidjan (OpenAerialMap, Maxar 2019, `EPSG:32630`)
- Guinea (OpenAerialMap, `EPSG:32628`)
- Geomatico sample (`EPSG:3857`) as a known-working control

See:

- [examples/cogs.ts](./examples/cogs.ts)
- related baseline: `/home/yuiseki/Workspaces/repos/_yuiseki/_study/study-maplibre-cog-protocol`

## Current reference tile

The current fixed reference tile is:

- example: `abidjan-oam-utm32630`
- tile: `z=13, x=4004, y=3974`

With the current browser-side `warp-nearest` path, that tile produced:

- `validPixelCount = 65536`
- `nonTransparentPixelCount = 65536`

This is the tile to compare later against a `rio-tiler` or `gdalwarp` reference PNG.

## Why reprojection / resampling is required

MapLibre requests raster tiles in Web Mercator z/x/y space. A UTM COG stores pixels in a different projected CRS. To render correctly, the runtime must:

1. compute the target Web Mercator tile bounds
2. transform those bounds into the source CRS
3. choose a suitable overview level
4. read the corresponding source window from the COG
5. resample pixels into a 256x256 or 512x512 raster tile

Without that, the browser is only reading pixels; it is not actually warping them.

## Quick start

```bash
npm install
npm run dev
```

## GitHub Pages

The repo is configured to deploy to GitHub Pages from `main` with GitHub Actions.

- expected URL: `https://yuiseki.github.io/poc-maplibre-cog-warp-protocol/`
- workflow: [`.github/workflows/deploy-pages.yml`](./.github/workflows/deploy-pages.yml)

The workflow builds with:

```bash
VITE_BASE_PATH=/poc-maplibre-cog-warp-protocol/
```

Local development does not need that variable. `npm run dev` keeps using `/`.

## Scripts

```bash
npm run dev
npm run build
npm run preview
npm run test
```

## Repository layout

```text
src/
  main.ts
  map.ts
  protocol/
    cogwarpProtocol.ts
  cog/
  geo/
    tileMath.ts
  warp/
  workers/
examples/
docs/
```

## Current limitations

- `warp-nearest` is now per-pixel inverse mapping, but still nearest-neighbor only
- source window estimation still uses a densified envelope, not an exact footprint clip
- overview affine metadata is not directly available on some images, so overview extents/resolutions are estimated from the base image
- `GTRasterTypeGeoKey` is currently treated as `PixelIsArea`; `PixelIsPoint` is only logged, not corrected
- `ModelTransformationTag` with rotation/shear is only logged; the current PoC assumes north-up affine terms
- no nodata logic yet
- no bilinear or cubic resampling yet
- no worker offloading yet
- no mosaic logic yet
- network failures from remote object storage are still possible and should be treated as part of the experiment

## Next experiments

1. compare the fixed reference tile against `rio-tiler` or `gdalwarp` output
2. move warp execution into a Web Worker
3. add nodata handling and alpha
4. add bilinear resampling
5. investigate whether OpenLayers GeoTIFF reprojection patterns or `gdal3.js` are worth borrowing
6. compare main-thread vs worker execution and quantify the cost

## Reference comparison preparation

The intended reference workflow is:

1. keep the COG URL and tile fixed (`abidjan-oam-utm32630`, `13/4004/3974`)
2. generate a PNG for the same z/x/y with `rio-tiler` or `gdalwarp`
3. save that PNG under `docs/reference/` or `examples/reference/`
4. visually compare it with the browser-side result
5. later, add a pixel-diff step once the warp path stabilizes

import { EXAMPLE_COGS } from '../examples/cogs'
import { readCogMetadata } from './cog/readCogMetadata'
import { tileCoordinateFromLngLat } from './geo/tileMath'
import { createMap } from './map'
import type { CogwarpMode } from './protocol/cogwarpProtocol'
import './style.css'
import { warpTileNearest } from './warp/warpTileNearest'

const initialExample = EXAMPLE_COGS[0]
const initialMode: CogwarpMode = 'debug'

function formatModeLabel(mode: CogwarpMode): string {
  return mode === 'debug' ? 'debug-grid' : mode
}

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <div class="app-shell">
    <aside class="sidebar">
      <h1>poc-maplibre-cog-warp-protocol</h1>
      <p class="lede">
        Client-side raster warp experiment for non-GoogleMapsCompatible COGs with
        <code>MapLibre GL JS addProtocol</code>.
      </p>

      <label class="field">
        <span>Example COG</span>
        <select id="example-select"></select>
      </label>

      <label class="field">
        <span>Protocol mode</span>
        <select id="mode-select">
          <option value="debug">debug-grid</option>
          <option value="warp-nearest">warp-nearest</option>
        </select>
      </label>

      <div class="button-row">
        <button id="inspect-button" type="button">Inspect metadata</button>
      </div>

      <section class="panel">
        <h2>Current goal</h2>
        <ul>
          <li>Prove that <code>cogwarp://</code> can feed raster tiles into MapLibre.</li>
          <li>Use real UTM COGs that failed under reprojection-free protocols.</li>
          <li>Keep the current implementation intentionally simple and inspectable.</li>
        </ul>
      </section>

      <section class="panel">
        <h2>Status</h2>
      <p id="status-line">Debug raster tile protocol active.</p>
        <p class="muted">Open DevTools to inspect z/x/y requests and target EPSG:3857 tile bounds.</p>
      </section>

      <section class="panel">
        <h2>Inspect output</h2>
        <pre id="inspect-output" class="inspect-output">No metadata inspected yet.</pre>
      </section>
    </aside>
    <main class="map-column">
      <div id="map"></div>
    </main>
  </div>
`

const select = document.querySelector<HTMLSelectElement>('#example-select')!
const modeSelect = document.querySelector<HTMLSelectElement>('#mode-select')!
const statusLine = document.querySelector<HTMLParagraphElement>('#status-line')!
const inspectButton = document.querySelector<HTMLButtonElement>('#inspect-button')!
const inspectOutput = document.querySelector<HTMLPreElement>('#inspect-output')!
for (const example of EXAMPLE_COGS) {
  const option = document.createElement('option')
  option.value = example.id
  option.textContent = example.label
  select.append(option)
}
select.value = initialExample.id
modeSelect.value = initialMode

const { map, setExample, setMode } = createMap(
  document.querySelector<HTMLDivElement>('#map')!,
  initialExample,
  initialMode,
)

select.addEventListener('change', () => {
  const next = EXAMPLE_COGS.find((example) => example.id === select.value)
  if (!next) {
    return
  }
  setExample(next)
  statusLine.textContent = `${formatModeLabel(modeSelect.value as CogwarpMode)} active for ${next.id}`
})

modeSelect.addEventListener('change', () => {
  setMode(modeSelect.value as CogwarpMode)
  statusLine.textContent = `${formatModeLabel(modeSelect.value as CogwarpMode)} active for ${select.value}`
})

inspectButton.addEventListener('click', async () => {
  const active = EXAMPLE_COGS.find((example) => example.id === select.value) ?? initialExample
  const center = map.getCenter()
  const tile = tileCoordinateFromLngLat(center.lng, center.lat, Math.round(map.getZoom()))

  inspectButton.disabled = true
  inspectOutput.textContent = 'Inspecting…'

  try {
    const metadata = await readCogMetadata(active.cogUrl)
  const warpAttempt = await warpTileNearest(active.cogUrl, tile)
    console.log('[cogwarp] metadata', metadata)
    console.log('[cogwarp] warpAttempt', warpAttempt.plan)
    inspectOutput.textContent = JSON.stringify(
      {
        example: active.id,
        tile,
        sourceProjection: metadata.sourceProjection,
        rasterWarnings: metadata.rasterWarnings,
        imageCount: metadata.imageCount,
        baseBoundingBox: metadata.baseBoundingBox,
        sourceBaseResolution: metadata.baseResolution,
        overviewResolutions: metadata.images.map((entry) => ({
          index: entry.index,
          resolution: entry.estimatedResolution,
        })),
        selectedOverviewIndex: warpAttempt.plan.selectedOverviewIndex,
        selectedOverviewResolution: warpAttempt.plan.selectedOverviewResolution,
        sourceWindow: warpAttempt.plan.sourceWindow,
        sourceWindowSize: warpAttempt.plan.sourceWindowSize,
        targetResolutionInSourceUnits: warpAttempt.plan.targetResolutionInSourceUnits,
        validPixelCount: warpAttempt.plan.validPixelCount,
        nonTransparentPixelCount: warpAttempt.plan.nonTransparentPixelCount,
      },
      null,
      2,
    )
    statusLine.textContent = `Metadata inspected for ${active.id}`
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error('[cogwarp] inspect failed', { example: active.id, message })
    inspectOutput.textContent = JSON.stringify(
      {
        example: active.id,
        error: message,
      },
      null,
      2,
    )
    statusLine.textContent = `Inspect failed for ${active.id}`
  } finally {
    inspectButton.disabled = false
  }
})

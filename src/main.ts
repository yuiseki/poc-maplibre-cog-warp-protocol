import { EXAMPLE_COGS } from '../examples/cogs'
import { createMap } from './map'
import './style.css'

const initialExample = EXAMPLE_COGS[0]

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
    </aside>
    <main class="map-column">
      <div id="map"></div>
    </main>
  </div>
`

const select = document.querySelector<HTMLSelectElement>('#example-select')!
for (const example of EXAMPLE_COGS) {
  const option = document.createElement('option')
  option.value = example.id
  option.textContent = example.label
  select.append(option)
}
select.value = initialExample.id

const { setExample } = createMap(document.querySelector<HTMLDivElement>('#map')!, initialExample)

select.addEventListener('change', () => {
  const next = EXAMPLE_COGS.find((example) => example.id === select.value)
  if (!next) {
    return
  }
  setExample(next)
})

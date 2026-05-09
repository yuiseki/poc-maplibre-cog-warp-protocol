import type { AddProtocolAction } from 'maplibre-gl'

import { formatBbox, parseTilePath, tileBbox3857 } from '../geo/tileMath'

export type CogwarpMode = 'debug-grid'

export type ParsedCogwarpRequest = {
  z: number
  x: number
  y: number
  cogUrl: string | null
  mode: CogwarpMode
  rawUrl: string
}

let protocolRegistered = false

export function buildCogwarpTileTemplate(cogUrl: string, mode: CogwarpMode = 'debug-grid'): string {
  const params = new URLSearchParams()
  params.set('mode', mode)
  params.set('cog', cogUrl)
  return `cogwarp://tiles/{z}/{x}/{y}.png?${params.toString()}`
}

export function parseCogwarpRequest(rawUrl: string): ParsedCogwarpRequest {
  const url = new URL(rawUrl)
  const { z, x, y } = parseTilePath(url.pathname)
  const mode = (url.searchParams.get('mode') ?? 'debug-grid') as CogwarpMode
  const cogUrl = url.searchParams.get('cog')

  return {
    z,
    x,
    y,
    cogUrl,
    mode,
    rawUrl,
  }
}

async function canvasToPngArrayBuffer(
  canvas: OffscreenCanvas | HTMLCanvasElement,
): Promise<ArrayBuffer> {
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

      reject(new Error('Failed to encode canvas to PNG blob'))
    }, 'image/png')
  })

  return await blob.arrayBuffer()
}

function createCanvas(size: number): OffscreenCanvas | HTMLCanvasElement {
  if (typeof OffscreenCanvas !== 'undefined') {
    return new OffscreenCanvas(size, size)
  }

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  return canvas
}

function getCanvas2dContext(
  canvas: OffscreenCanvas | HTMLCanvasElement,
): OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D {
  const context = canvas.getContext('2d')

  if (!context) {
    throw new Error('2D canvas context is unavailable')
  }

  return context as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D
}

export async function createDebugGridTile(parsed: ParsedCogwarpRequest, tileSize = 256): Promise<ArrayBuffer> {
  const canvas = createCanvas(tileSize)
  const context = getCanvas2dContext(canvas)

  const bbox = tileBbox3857(parsed.z, parsed.x, parsed.y)
  const hue = (parsed.x * 23 + parsed.y * 11 + parsed.z * 17) % 360

  context.fillStyle = `hsl(${hue} 70% 18%)`
  context.fillRect(0, 0, tileSize, tileSize)

  context.strokeStyle = 'rgba(255,255,255,0.28)'
  context.lineWidth = 1
  for (let step = 0; step <= tileSize; step += tileSize / 4) {
    context.beginPath()
    context.moveTo(step, 0)
    context.lineTo(step, tileSize)
    context.stroke()

    context.beginPath()
    context.moveTo(0, step)
    context.lineTo(tileSize, step)
    context.stroke()
  }

  context.fillStyle = '#ffffff'
  context.font = 'bold 18px sans-serif'
  context.fillText(`z${parsed.z}/${parsed.x}/${parsed.y}`, 12, 28)
  context.font = '12px monospace'
  context.fillText(parsed.mode, 12, 50)
  if (parsed.cogUrl) {
    context.fillText(parsed.cogUrl.slice(0, 42), 12, 72)
  }
  context.fillText(formatBbox(bbox), 12, tileSize - 18)

  return await canvasToPngArrayBuffer(canvas)
}

export const cogwarpProtocol: AddProtocolAction = async (requestParameters) => {
  const parsed = parseCogwarpRequest(requestParameters.url)
  const targetTileBbox = tileBbox3857(parsed.z, parsed.x, parsed.y)

  console.debug('[cogwarp] debug-grid request', {
    parsed,
    targetTileBbox,
  })

  return {
    data: await createDebugGridTile(parsed),
    cacheControl: 'no-store',
  }
}

export function registerCogwarpProtocol(
  addProtocol: (name: string, action: AddProtocolAction) => void,
): void {
  if (protocolRegistered) {
    return
  }

  addProtocol('cogwarp', cogwarpProtocol)
  protocolRegistered = true
}

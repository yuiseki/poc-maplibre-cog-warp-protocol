export type CogWarpWorkerMessage =
  | {
      type: 'warp-tile'
      cogUrl: string
      z: number
      x: number
      y: number
      tileSize: number
    }

export type CogWarpWorkerResponse =
  | {
      type: 'not-implemented'
      message: string
    }

self.onmessage = (event: MessageEvent<CogWarpWorkerMessage>) => {
  self.postMessage({
    type: 'not-implemented',
    message: `Worker scaffold received ${event.data.type}. Main-thread execution is used in the current milestone.`,
  } satisfies CogWarpWorkerResponse)
}

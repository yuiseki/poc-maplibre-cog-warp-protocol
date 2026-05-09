import { describe, expect, it } from 'vitest'

import { buildCogwarpTileTemplate, parseCogwarpRequest } from './cogwarpProtocol'

describe('cogwarpProtocol', () => {
  it('builds a custom protocol tile template', () => {
    const template = buildCogwarpTileTemplate('https://example.com/test.tif')
    expect(template).toContain('cogwarp://tiles/{z}/{x}/{y}.png')
    expect(template).toContain('mode=debug')
    expect(template).toContain('cog=https%3A%2F%2Fexample.com%2Ftest.tif')
  })

  it('parses the custom protocol URL into z/x/y and COG URL', () => {
    const parsed = parseCogwarpRequest(
      'cogwarp://tiles/13/7248/3369.png?mode=debug&cog=https%3A%2F%2Fexample.com%2Ftest.tif',
    )

    expect(parsed).toEqual({
      z: 13,
      x: 7248,
      y: 3369,
      mode: 'debug',
      cogUrl: 'https://example.com/test.tif',
      rawUrl: 'cogwarp://tiles/13/7248/3369.png?mode=debug&cog=https%3A%2F%2Fexample.com%2Ftest.tif',
    })
  })

  it('accepts the legacy debug-grid alias', () => {
    const parsed = parseCogwarpRequest(
      'cogwarp://tiles/13/7248/3369.png?mode=debug-grid&cog=https%3A%2F%2Fexample.com%2Ftest.tif',
    )

    expect(parsed.mode).toBe('debug')
  })
})

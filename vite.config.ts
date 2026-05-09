import { defineConfig } from 'vite'

function normalizeBasePath(value: string | undefined): string {
  if (!value || value === '/') {
    return '/'
  }

  const trimmed = value.replace(/^\/+|\/+$/g, '')
  return trimmed.length > 0 ? `/${trimmed}/` : '/'
}

export default defineConfig(() => ({
  base: normalizeBasePath(process.env.VITE_BASE_PATH),
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  test: {
    environment: 'node',
  },
}))

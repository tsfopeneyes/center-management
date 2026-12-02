import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import https from 'node:https'
import { readFileSync } from 'node:fs'

import legacy from '@vitejs/plugin-legacy'
import { christmasLocalPreview } from './scripts/haifn-christmas-local.mjs'

// https://vitejs.dev/config/
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const authTarget = new URL(env.VITE_ACCOUNT_AUTH_BASE_URL || `${env.VITE_SUPABASE_URL}/functions/v1/account-auth`)
  const authAgent = new https.Agent({ keepAlive: true, maxSockets: 8, maxFreeSockets: 2, timeout: 40000 })
  return ({
  define: mode === 'development'
    ? { 'import.meta.env.VITE_ACCOUNT_AUTH_BASE_URL': JSON.stringify('/account-auth-local') }
    : {},
  // This worktree shares installed packages with the production worktree, but
  // keeps Vite's optimized dependency output separate to prevent 504 stale-cache errors.
  cacheDir: 'node_modules/.vite-frontend-redesign',
  optimizeDeps: {
    entries: ['index.html']
  },
  plugins: [
    command === 'serve' && christmasLocalPreview(),
    {
      name: 'local-hosting-redirects',
      configureServer(server) {
        // Read on each request so QR destination changes need no restart.
        // Only exact paths are handled here; Firebase owns production redirects.
        server.middlewares.use((request, response, next) => {
          if (!['GET', 'HEAD'].includes(request.method)) return next()
          const { hosting } = JSON.parse(readFileSync(new URL('./firebase.json', import.meta.url), 'utf8'))
          const pathname = new URL(request.url, 'http://localhost').pathname
          const redirect = hosting.redirects?.find(rule => rule.source === pathname)
          if (!redirect) return next()
          response.writeHead(redirect.type, {
            Location: redirect.destination,
            'Cache-Control': 'no-store, max-age=0'
          })
          response.end()
        })
      }
    },
    react(),
    command === 'build' && legacy({
      targets: ['chrome >= 60', 'safari >= 11'],
      polyfills: true
    })
  ].filter(Boolean),
  build: {
    target: ['chrome60', 'es2015'],
    rollupOptions: {
      output: {
        entryFileNames: `assets/[name].[hash].js`,
        chunkFileNames: `assets/[name].[hash].js`,
        assetFileNames: `assets/[name].[hash].[ext]`
      }
    }
  },
  server: {
    // SCI Challenge uses 2000; keep SCI Center on its own stable address.
    port: 1000,
    strictPort: true,
    // Codex can retain hidden preview tabs. Their HMR reconnects used to make
    // every server start recompile the app several times before the visible
    // tab could respond. A normal refresh is deterministic and much faster.
    hmr: false,
    watch: {
      // Browser smoke-test profiles contain databases and lock files that
      // change continuously. Watching them can restart Vite in a loop.
      ignored: ['**/.chrome-*/**', '**/.edge-*/**', '**/.codex-*/**']
    },
    proxy: {
      '/center-api-local': {
        target: new URL(env.VITE_SUPABASE_URL).origin,
        changeOrigin: true,
        headers: { origin: 'https://app.schoolchurchimpact.org' },
        rewrite: path => path.replace(/^\/center-api-local/, '/functions/v1/center-api'),
      },
      '/naver-api': {
        target: 'https://openapi.naver.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/naver-api/, '')
      },
      '/account-auth-local': {
        target: authTarget.origin,
        agent: authAgent,
        proxyTimeout: 35000,
        timeout: 40000,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/account-auth-local/, authTarget.pathname.replace(/\/$/, '')),
        bypass: (request) => {
          delete request.headers.origin
        },
        configure: (proxy) => {
          proxy.on('error', (error, request, response) => {
            // Log connection codes only, never login bodies or authorization headers.
            console.warn('[local-account-auth]', error.code || 'CONNECTION_FAILED')
            if (response && 'writeHead' in response && !response.headersSent) {
              response.writeHead(502, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
              response.end(JSON.stringify({ error: 'local_proxy_unavailable' }))
            }
          })
          proxy.on('close', () => authAgent.destroy())
        }
      }
    }
  }
  })
})

import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import manifest from './package.json' with { type: 'json' }

export default defineConfig({
  plugins: [
    react(),
    tailwind(),
    {
      name: 'netscope-dev-refresh',
      apply: 'serve',
      transformIndexHtml(html) {
        return html
          .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
          .replace("connect-src 'self'", "connect-src 'self' ws://127.0.0.1:*")
      },
    },
  ],
  base: './',
  define: { __NETSCOPE_VERSION__: JSON.stringify(manifest.version) },
})

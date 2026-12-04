import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import manifest from './package.json' with { type: 'json' }

export default defineConfig({
  plugins: [
    {
      name: 'cloudflare-final-packet-loss-result',
      enforce: 'pre',
      transform(code, id) {
        if (!id.replaceAll('\\', '/').endsWith('/@cloudflare/speedtest/dist/speedtest.js')) return
        // 1.17.0 only caches packet loss while early receipts arrive. Publish the
        // engine's final result to include late receipts and runs with no replies.
        const callback = /(engine\.onMsgReceived = \(\) => \{\s+msmResults\.results = Object\.assign\(\{\}, engine\.results\);\s+this\.onResultsChange\(\{ type \}\);\s+\};\s+engine\.onFinished = )\(\) => \{(\s+)msmResults\.finished = true;/
        if (!callback.test(code)) throw new Error('Review the Cloudflare packet loss result adapter after upgrading the engine.')
        return code.replace(callback, '$1(results) => {$2msmResults.results = results;$2msmResults.finished = true;')
      },
    },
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
  optimizeDeps: { exclude: ['@cloudflare/speedtest'] },
  build: { rolldownOptions: { input: { main: 'index.html', turn: 'turn.html' } } },
  define: { __NETSCOPE_VERSION__: JSON.stringify(manifest.version) },
})

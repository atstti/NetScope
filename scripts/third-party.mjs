import { cpSync, copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// Packages used by the renderer, including its bundled runtime dependencies.
const bundled = [
  '@cloudflare/speedtest', '@fontsource/ibm-plex-mono', '@fontsource/inter', '@fontsource/space-grotesk',
  'echarts', 'electron', 'lucide-react', 'react', 'react-dom', 'scheduler', 'tailwindcss', 'tslib', 'zrender',
]
mkdirSync('notices', { recursive: true })
const metadata = bundled.map(name => {
  const path = join('node_modules', name)
  const manifest = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'))
  const files = readdirSync(path).filter(file => /^(license|notice|copyright)/i.test(file) && file !== 'licenses')
  if (!files.length) throw new Error(`No upstream license text found for ${name}`)
  const destination = join('notices', name.replaceAll('/', '-'))
  mkdirSync(destination, { recursive: true })
  for (const file of files) copyFileSync(join(path, file), join(destination, file))
  if (name === 'echarts') cpSync(join(path, 'licenses'), join(destination, 'licenses'), { recursive: true })
  return `${name}@${manifest.version} — ${manifest.license}`
})
writeFileSync('notices/THIRD_PARTY.txt', metadata.join('\n') + '\n')

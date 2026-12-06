import { useEffect, useRef } from 'react'
import { formatReading } from '../measurement'

const WIDTH = 420
const HEIGHT = 300
const CENTER = { x: 210, y: 190 }
const START = Math.PI * 0.78
const SWEEP = Math.PI * 1.44
const TICKS = 60
const TRACK_RADIUS = 155
const SCALE_LABEL = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })

const PALETTES = {
  dark: {
    download: { accent: '#42d8fb', start: '#1185b7', tip: '#d2faff', ticks: '#6ce7ff' },
    upload: { accent: '#b196ff', start: '#6d5be1', tip: '#f3eaff', ticks: '#cebaff' },
  },
  light: {
    download: { accent: '#12a8cb', start: '#006d91', tip: '#005c77', ticks: '#00788f' },
    upload: { accent: '#9370e8', start: '#6b48bb', tip: '#523299', ticks: '#6845be' },
  },
}
type Palette = typeof PALETTES.dark.download

const DIAL = {
  dark: {
    bevel: ['#314861', '#21334b', '#18263a'], edge: '#0b141f', track: '#18283c',
    rim: '#3c526c', innerRim: '#0e1828', guide: '#223146',
    major: '#8ba0bb', medium: '#526a86', minor: '#3b5069', labels: '#b9c9dc',
  },
  light: {
    bevel: ['#c4d5e4', '#d9e5ef', '#aebfd2'], edge: '#a2b6ca', track: '#dce7f0',
    rim: '#93aac1', innerRim: '#aebed1', guide: '#c1d0de',
    major: '#5d768e', medium: '#7c91a7', minor: '#a6b7c7', labels: '#45607a',
  },
}
type DialColors = typeof DIAL.dark

function point(radius: number, position: number) {
  const angle = START + position * SWEEP
  return [CENTER.x + radius * Math.cos(angle), CENTER.y + radius * Math.sin(angle)] as const
}

function arc(
  context: CanvasRenderingContext2D, radius: number, width: number,
  paint: string | CanvasGradient, from = 0, to = 1,
) {
  context.lineWidth = width
  context.strokeStyle = paint
  context.beginPath()
  context.arc(CENTER.x, CENTER.y, radius, START + SWEEP * from, START + SWEEP * to)
  context.stroke()
}

function drawTrack(context: CanvasRenderingContext2D, dial: DialColors) {
  const bevel = context.createLinearGradient(78, 35, 340, 295)
  bevel.addColorStop(0, dial.bevel[0])
  bevel.addColorStop(0.44, dial.bevel[1])
  bevel.addColorStop(1, dial.bevel[2])

  arc(context, TRACK_RADIUS, 21, dial.edge)
  arc(context, TRACK_RADIUS, 18, bevel)
  arc(context, TRACK_RADIUS, 12, dial.track)
  arc(context, TRACK_RADIUS + 8, 1, dial.rim)
  arc(context, TRACK_RADIUS - 9, 1, dial.innerRim)
  arc(context, TRACK_RADIUS - 39, 1, dial.guide)
}

function drawScale(context: CanvasRenderingContext2D, ratio: number, span: number, palette: Palette, dial: DialColors) {
  context.font = '16px "IBM Plex Mono", monospace'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (let i = 0; i <= TICKS; i += 1) {
    const part = i / TICKS
    const major = i % 12 === 0
    const medium = i % 6 === 0
    const lit = ratio > 0 && part <= ratio
    context.strokeStyle = lit
      ? (major ? palette.tip : palette.ticks)
      : (major ? dial.major : medium ? dial.medium : dial.minor)
    context.lineWidth = major ? 2 : medium ? 1.4 : 1
    const outer = TRACK_RADIUS - 19
    const inner = outer - (major ? 14 : medium ? 10 : 6)
    context.beginPath()
    context.moveTo(...point(inner, part))
    context.lineTo(...point(outer, part))
    context.stroke()

    if (major) {
      context.fillStyle = lit ? palette.tip : dial.labels
      context.fillText(SCALE_LABEL.format(span * part), ...point(TRACK_RADIUS - 51, part))
    }
  }
}

function drawProgress(
  context: CanvasRenderingContext2D, ratio: number, palette: Palette, pulse: number,
) {
  if (ratio > 0) {
    // Stretch the gradient over the measured portion so low readings still have a bright end.
    const fraction = SWEEP * ratio / (Math.PI * 2)
    const fill = context.createConicGradient(START, CENTER.x, CENTER.y)
    fill.addColorStop(0, palette.start)
    fill.addColorStop(fraction * 0.62, palette.accent)
    fill.addColorStop(fraction, palette.tip)
    fill.addColorStop(1, palette.start)

    context.save()
    context.shadowColor = palette.accent + '8c'
    context.shadowBlur = 10 + pulse * 8
    arc(context, TRACK_RADIUS, 14, fill, 0, ratio)
    context.restore()
    arc(context, TRACK_RADIUS + 3.2, 1.3, palette.tip + 'aa', 0, ratio)
  }

  const [x, y] = point(TRACK_RADIUS, ratio)
  const glowRadius = 15 + pulse * 7
  const halo = context.createRadialGradient(x, y, 4, x, y, glowRadius)
  halo.addColorStop(0, palette.accent + '9e')
  halo.addColorStop(0.46, palette.accent + '42')
  halo.addColorStop(1, palette.accent + '00')
  context.fillStyle = halo
  context.fillRect(x - glowRadius, y - glowRadius, glowRadius * 2, glowRadius * 2)

  context.fillStyle = palette.tip
  context.beginPath()
  context.arc(x, y, 4.5, 0, Math.PI * 2)
  context.fill()
}

function draw(
  context: CanvasRenderingContext2D, ratio: number, span: number, palette: Palette,
  hasReading: boolean, pulse: number, dial: DialColors,
) {
  context.clearRect(0, 0, WIDTH, HEIGHT)
  context.lineCap = 'round'
  drawTrack(context, dial)
  drawScale(context, ratio, span, palette, dial)
  if (hasReading) drawProgress(context, ratio, palette, pulse)
}

type Props = {
  reading: number | null
  range: number
  direction: 'download' | 'upload'
  measuring: boolean
  animate: boolean
  completed: boolean
  light: boolean
}

export function Gauge({ reading, range, direction, measuring, animate, completed, light }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const previous = useRef(0)
  const theme = light ? 'light' : 'dark'
  const palette = PALETTES[theme][direction]
  const dial = DIAL[theme]
  const displayValue = reading === null ? '—' : formatReading(reading)
  const numeralCount = displayValue.replace(/\D/g, '').length
  const displaySize = `${66 / Math.max(4, numeralCount)}cqi`
  const outOfRange = reading !== null && reading > range
  const caption = completed ? '90th percentile' : measuring ? 'Latest measured sample' : 'Waiting for measurement'

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 3)
    const width = Math.round(WIDTH * pixelRatio)
    const height = Math.round(HEIGHT * pixelRatio)
    if (element.width !== width || element.height !== height) {
      element.width = width
      element.height = height
    }
    context.setTransform(width / WIDTH, 0, 0, height / HEIGHT, 0, 0)

    const start = previous.current
    const target = Math.min((reading ?? 0) / range, 1)
    const interpolate = animate && reading !== null && start !== target
    const firstFrame = performance.now()
    let token = 0
    const frame = (time: number) => {
      const progress = Math.max(0, Math.min((time - firstFrame) / 440, 1))
      const ratio = interpolate ? start + (target - start) * (1 - (1 - progress) ** 3) : target
      const pulse = measuring && interpolate ? Math.sin(progress * Math.PI) : 0
      previous.current = ratio
      draw(context, ratio, range, palette, reading !== null, pulse, dial)
      if (interpolate && progress < 1) token = requestAnimationFrame(frame)
    }

    frame(firstFrame)
    return () => cancelAnimationFrame(token)
  }, [reading, range, palette, dial, animate, measuring])

  return (
    <div className="gauge" style={{
      '--gauge-value-size': displaySize,
    } as React.CSSProperties}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="gauge-readout" title={caption}>
        <div className={reading === null ? 'gauge-value pending' : 'gauge-value'} aria-live="off">
          {displayValue}
        </div>
        <div className="gauge-unit">Mbps</div>
        {outOfRange && <div className="gauge-limit">Out of range</div>}
      </div>
    </div>
  )
}

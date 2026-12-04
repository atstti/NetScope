import { useEffect, useRef } from 'react'
import { ArrowDown, ArrowUp, GaugeIcon } from 'lucide-react'
import { formatReading } from '../measurement'

const WIDTH = 420
const HEIGHT = 300
const CENTER = { x: 210, y: 198 }
const START = Math.PI * 0.78
const SWEEP = Math.PI * 1.44
const TICKS = 60
const RADIUS = 146

function point(radius: number, position: number) {
  const angle = START + position * SWEEP
  return [CENTER.x + radius * Math.cos(angle), CENTER.y + radius * Math.sin(angle)] as const
}

function draw(context: CanvasRenderingContext2D, ratio: number, span: number, color: string) {
  context.clearRect(0, 0, WIDTH, HEIGHT)
  context.lineCap = 'round'
  context.lineWidth = 2
  context.strokeStyle = '#2a394c'
  context.beginPath()
  context.arc(CENTER.x, CENTER.y, RADIUS + 11, START, START + SWEEP)
  context.stroke()

  context.lineWidth = 1
  context.strokeStyle = '#1d2b3b'
  context.beginPath()
  context.arc(CENTER.x, CENTER.y, RADIUS - 29, START, START + SWEEP)
  context.stroke()

  context.font = '13px "IBM Plex Mono", monospace'
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (let i = 0; i <= TICKS; i += 1) {
    const part = i / TICKS
    const major = i % 12 === 0
    const medium = i % 6 === 0
    if (ratio > 0 && part <= ratio) context.strokeStyle = color
    else context.strokeStyle = major ? '#73869e' : medium ? '#45566e' : '#33465d'
    context.lineWidth = major ? 1.35 : 1
    context.beginPath()
    context.moveTo(...point(RADIUS - (major ? 15 : medium ? 10 : 6), part))
    context.lineTo(...point(RADIUS, part))
    context.stroke()

    if (major) {
      const label = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 })
        .format(span * part)
      context.fillStyle = '#b9c6d9'
      context.fillText(label, ...point(RADIUS - 42, part))
    }
  }

  if (ratio <= 0) return
  context.strokeStyle = color
  context.lineWidth = 2
  context.beginPath()
  context.arc(CENTER.x, CENTER.y, RADIUS + 11, START, START + SWEEP * ratio)
  context.stroke()
  context.beginPath()
  context.arc(...point(RADIUS + 11, ratio), 3.5, 0, Math.PI * 2)
  context.fillStyle = color
  context.fill()
}

type Props = {
  reading: number | null
  range: number
  direction: 'download' | 'upload'
  measuring: boolean
  animate: boolean
  completed: boolean
}

export function Gauge({ reading, range, direction, measuring, animate, completed }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const previous = useRef(0)
  const color = direction === 'download' ? '#42d8fb' : '#b196ff'
  const DirectionIcon = direction === 'download' ? ArrowDown : ArrowUp

  useEffect(() => {
    const element = canvas.current
    const context = element?.getContext('2d')
    if (!element || !context) return
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 3)
    element.width = WIDTH * pixelRatio
    element.height = HEIGHT * pixelRatio
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    const start = previous.current
    const target = Math.min((reading ?? 0) / range, 1)
    const interpolate = animate && reading !== null && start !== target
    let token = 0
    let firstFrame: number | undefined

    const frame = (time: number) => {
      firstFrame ??= time
      const progress = Math.min((time - firstFrame) / 420, 1)
      const ratio = interpolate ? start + (target - start) * (1 - (1 - progress) ** 3) : target
      previous.current = ratio
      draw(context, ratio, range, color)
      if (interpolate && progress < 1) token = requestAnimationFrame(frame)
    }

    frame(performance.now())
    return () => cancelAnimationFrame(token)
  }, [reading, range, color, animate])

  return (
    <div className="gauge" style={{ '--meter-color': color } as React.CSSProperties}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="gauge-readout">
        <span className={measuring || reading !== null ? 'readout-tag active' : 'readout-tag'}>
          {measuring || reading !== null ? <DirectionIcon size={14} /> : <GaugeIcon size={14} />}
          {direction === 'download' ? 'DOWNLOAD' : 'UPLOAD'}
        </span>
        <div className={reading === null ? 'gauge-value pending' : 'gauge-value'} aria-live="off">
          {reading === null ? '—' : formatReading(reading)}
        </div>
        <div className="gauge-unit">Mbps</div>
      </div>
      <div className="gauge-caption">
        {reading !== null && reading > range ? 'Out of range' : completed ? '90th percentile' : measuring ? 'Latest measured sample' : 'Waiting for measurement'}
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Expand, List, Radio } from 'lucide-react'
import { CanvasRenderer } from 'echarts/renderers'
import { EffectScatterChart, LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { graphic, init, use } from 'echarts/core'
import type { ComposeOption, ECharts } from 'echarts/core'
import type { EffectScatterSeriesOption, LineSeriesOption } from 'echarts/charts'
import type { GridComponentOption, TooltipComponentOption } from 'echarts/components'
import { formatReading, stats } from '../measurement'
import type { Channel, Sample, TestPhase, TestState } from '../measurement'
import { Dialog } from './Dialog'

use([CanvasRenderer, EffectScatterChart, LineChart, GridComponent, TooltipComponent])

const CHANNELS: Record<Channel, { name: string; color: string }> = {
  download: { name: 'Download', color: '#42d8fb' },
  upload: { name: 'Upload', color: '#b196ff' },
  latency: { name: 'Idle latency', color: '#64dfb3' },
  jitter: { name: 'Jitter', color: '#f3bd77' },
  downLoadedLatency: { name: 'Download loaded', color: '#42d8fb' },
  upLoadedLatency: { name: 'Upload loaded', color: '#b196ff' },
}

const VIEWS: Record<'throughput' | 'latency', {
  label: string
  unit: string
  channels: Channel[]
  live: Partial<Record<TestPhase, Channel>>
  guide: number
}> = {
  throughput: {
    label: 'Throughput', unit: 'Mbps', channels: ['download', 'upload'],
    live: { download: 'download', upload: 'upload' }, guide: 100,
  },
  latency: {
    label: 'Latency', unit: 'ms', channels: ['latency', 'jitter', 'downLoadedLatency', 'upLoadedLatency'],
    live: { latency: 'latency', download: 'downLoadedLatency', upload: 'upLoadedLatency' }, guide: 40,
  },
}
type View = keyof typeof VIEWS
type ChartOptions = ComposeOption<LineSeriesOption | EffectScatterSeriesOption | GridComponentOption | TooltipComponentOption>

function traceLatestSegment(
  chart: ECharts, channel: Channel, previous: number[], current: number[], color: string,
) {
  const [x1, y1] = chart.convertToPixel({ seriesId: channel }, previous)
  const [x2, y2] = chart.convertToPixel({ seriesId: channel }, current)
  const surface = chart.getZr()
  const segment = new graphic.Line({
    silent: true, z: 6,
    shape: { x1, y1, x2: x1, y2: y1 },
    style: { stroke: '#edfaff', lineWidth: 4.5, lineCap: 'round', opacity: 0.95, shadowColor: color, shadowBlur: 14 },
  })
  const remove = () => { surface.remove(segment) }
  surface.add(segment)
  segment.animateTo({ shape: { x2, y2 } }, {
    duration: 350, easing: 'cubicOut',
    done: () => segment.animateTo({ style: { opacity: 0 } }, { duration: 260, done: remove }),
  })
  return () => {
    segment.stopAnimation()
    remove()
  }
}

function Plot({ test, view, animate, expanded = false }: {
  test: TestState; view: View; animate: boolean; expanded?: boolean
}) {
  const node = useRef<HTMLDivElement>(null)
  const chart = useRef<ECharts>(null)
  const trace = useRef<{ key: string; remove: () => void } | null>(null)
  const config = VIEWS[view]
  const visible = config.channels.some(channel => test.series[channel].length > 0)

  useEffect(() => {
    if (!node.current) return
    const element = node.current
    const instance = init(element, undefined, { renderer: 'canvas' })
    chart.current = instance
    const resize = new ResizeObserver(() => {
      trace.current?.remove()
      instance.resize({ silent: true })
    })
    resize.observe(element)
    return () => {
      resize.disconnect()
      trace.current?.remove()
      trace.current = null
      instance.dispose()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    if (!chart.current) return
    const { channels, unit, guide } = config
    const start = test.startedAt ?? 0
    const timedPoint = ({ at, value }: Sample) => [Math.max(0, (at - start) / 1000), value]
    const elapsed = Math.max(0, ...channels.map(channel => ((test.series[channel].at(-1)?.at ?? start) - start) / 1000))
    const timeSpan = Math.max(5, Math.ceil((elapsed + 0.25) / 5) * 5)
    const live = test.status === 'running' ? config.live[test.phase] : undefined
    const color = live ? CHANNELS[live].color : undefined
    const liveSamples = live ? test.series[live] : undefined
    const current = liveSamples?.at(-1)
    const previous = liveSamples?.at(-2)
    const series: (LineSeriesOption | EffectScatterSeriesOption)[] = channels.map(channel => {
      const { name, color } = CHANNELS[channel]
      return {
        id: channel, type: 'line', name,
        data: test.series[channel].map((sample, index) => ({ id: `${sample.at}-${index}`, value: timedPoint(sample) })),
        showSymbol: true, symbolSize: channel === live ? 7 : 5, smooth: false,
        z: channel === live ? 4 : 3,
        lineStyle: { width: channel === live ? 4 : 3.4, color, shadowBlur: channel === live ? 12 : 4, shadowColor: color + '80' },
        areaStyle: {
          color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [
            { offset: 0, color: color + (channel === live ? '54' : '35') },
            { offset: 1, color: color + '04' },
          ] },
        },
        itemStyle: { color },
      }
    })
    if (animate && current && color) {
      series.push({
        id: 'live-point', type: 'effectScatter', data: [timedPoint(current)],
        silent: true, tooltip: { show: false },
        symbolSize: 10, z: 5,
        rippleEffect: { brushType: 'stroke', scale: 3.2, period: 1.35, number: 2 },
        itemStyle: { color },
      })
    }
    const axisText = { color: '#a8bad0', fontFamily: 'IBM Plex Mono', fontSize: 13 }
    const options: ChartOptions = {
      animation: animate,
      animationDuration: 360,
      animationDurationUpdate: 440,
      animationEasingUpdate: 'cubicOut',
      grid: { top: 25, bottom: 32, left: 64, right: 22 },
      tooltip: {
        trigger: 'axis', renderMode: 'richText', valueFormatter: value => {
          const reading = Array.isArray(value) ? value[1] : value
          return typeof reading === 'number' ? `${formatReading(reading)} ${unit}` : 'N/A'
        },
        axisPointer: { type: 'line', lineStyle: { color: '#8298b3', type: 'dashed' } },
        backgroundColor: '#101b2b', borderColor: '#39516d', textStyle: { color: '#e7edf6', fontSize: 14 },
      },
      xAxis: {
        type: 'value', min: 0, max: timeSpan, interval: timeSpan / 5,
        axisLabel: { ...axisText, formatter: '{value}s', hideOverlap: true },
        splitLine: { show: true, lineStyle: { color: '#223347' } },
        axisLine: { show: true, lineStyle: { color: '#3b506a' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value', min: 0, max: visible ? undefined : guide, splitNumber: 4,
        interval: visible ? undefined : guide / 4, minInterval: 0.1, name: unit, nameGap: 8,
        nameTextStyle: axisText,
        axisLabel: { ...axisText, hideOverlap: true },
        splitLine: { lineStyle: { color: '#223347' } },
      },
      series,
    }
    chart.current.setOption(options, { replaceMerge: ['series', 'yAxis'] })

    if (!animate || !live || !color || !current || !previous) {
      trace.current?.remove()
      trace.current = null
      return
    }
    const key = `${start}:${live}:${current.at}:${liveSamples?.length}`
    if (trace.current?.key !== key) {
      trace.current?.remove()
      trace.current = {
        key,
        remove: traceLatestSegment(chart.current, live, timedPoint(previous), timedPoint(current), color),
      }
    }
  }, [test, config, visible, animate])

  return (
    <div className={expanded ? 'plot expanded' : 'plot'}>
      <div ref={node} className="plot-canvas" role="img" aria-label={`${config.label} by elapsed time in seconds`} />
      {!visible && <div className="plot-empty"><Radio size={17} /><span>{test.status === 'running' ? 'Waiting for the first sample' : 'No samples yet'}</span></div>}
    </div>
  )
}

function ChannelName({ channel }: { channel: Channel }) {
  const { name, color } = CHANNELS[channel]
  return <span className="legend"><i style={{ background: color }} />{name}</span>
}

function SampleStats({ test, view }: { test: TestState; view: View }) {
  const { label, unit, channels } = VIEWS[view]
  return (
    <div className="plot-stats" role="table" aria-label={`${label} sample statistics`}>
      <div role="row" className="stats-head"><span role="columnheader">Channel</span><span role="columnheader">Current</span><span role="columnheader">Min</span><span role="columnheader">Max</span><span role="columnheader">Avg</span></div>
      {channels.map(channel => {
        const { latest, min, max, mean } = stats(test.series[channel])
        return <div role="row" key={channel}>
          <span role="cell"><ChannelName channel={channel} /><small>{unit}</small></span>
          {[latest, min, max, mean].map((value, index) => <span role="cell" key={index}>{formatReading(value)}</span>)}
        </div>
      })}
    </div>
  )
}

export function SignalChart({ test, animate }: { test: TestState; animate: boolean }) {
  const [view, setView] = useState<View>('throughput')
  const [popup, setPopup] = useState<'graph' | 'stats' | null>(null)
  const { label, unit, channels } = VIEWS[view]
  return (
    <section className="panel signal-panel" id="signals" aria-labelledby="signals-heading">
      <div className="panel-heading">
        <h2 id="signals-heading"><Radio size={19} /> Live signal</h2>
        <div className="plot-actions">
          <div className="segmented" aria-label="Signal view">
            {(Object.keys(VIEWS) as View[]).map(key => (
              <button key={key} aria-pressed={key === view} onClick={() => setView(key)}>{VIEWS[key].label}</button>
            ))}
          </div>
          <button className="icon-button expand-button" aria-haspopup="dialog" onClick={() => setPopup('graph')} aria-label="Expand graph" title="Expand graph"><Expand size={17} /></button>
        </div>
      </div>
      <Plot key={view} test={test} view={view} animate={animate} />
      <div className="signal-footer">
        <ul className="signal-readings" aria-label="Latest signal samples">
          {channels.map(channel => {
            const current = test.series[channel].at(-1)?.value ?? null
            return <li key={channel}><ChannelName channel={channel} /><strong>{formatReading(current)}{current !== null && <small> {unit}</small>}</strong></li>
          })}
        </ul>
        <button className="secondary-button details-button" aria-haspopup="dialog" onClick={() => setPopup('stats')}><List size={16} /> Sample stats</button>
      </div>
      {popup === 'graph' && <Dialog wide title={`${label} · ${unit}`} close={() => setPopup(null)}>
        <Plot expanded test={test} view={view} animate={animate} />
        <SampleStats test={test} view={view} />
      </Dialog>}
      {popup === 'stats' && <Dialog wide title={`${label} sample statistics`} close={() => setPopup(null)}>
        <SampleStats test={test} view={view} />
      </Dialog>}
    </section>
  )
}

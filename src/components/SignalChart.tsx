import { useEffect, useRef, useState } from 'react'
import { Expand, Radio } from 'lucide-react'
import { CanvasRenderer } from 'echarts/renderers'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { init, use } from 'echarts/core'
import type { ComposeOption, ECharts } from 'echarts/core'
import type { LineSeriesOption } from 'echarts/charts'
import type { GridComponentOption, TooltipComponentOption } from 'echarts/components'
import { formatReading, stats } from '../measurement'
import type { Channel, TestState } from '../measurement'
import { Dialog } from './Dialog'

use([CanvasRenderer, LineChart, GridComponent, TooltipComponent])

const CHANNELS: Record<Channel, { name: string; color: string }> = {
  download: { name: 'Download', color: '#42d8fb' },
  upload: { name: 'Upload', color: '#b196ff' },
  latency: { name: 'Idle latency', color: '#64dfb3' },
  jitter: { name: 'Jitter', color: '#f3bd77' },
  downLoadedLatency: { name: 'Download loaded', color: '#42d8fb' },
  upLoadedLatency: { name: 'Upload loaded', color: '#b196ff' },
}

const VIEWS = {
  throughput: { label: 'Throughput', unit: 'Mbps', channels: ['download', 'upload'] as Channel[], guide: 100 },
  latency: { label: 'Latency', unit: 'ms', channels: ['latency', 'jitter', 'downLoadedLatency', 'upLoadedLatency'] as Channel[], guide: 40 },
}
type View = keyof typeof VIEWS
type ChartOptions = ComposeOption<LineSeriesOption | GridComponentOption | TooltipComponentOption>

function Plot({ test, view, expanded = false }: { test: TestState; view: View; expanded?: boolean }) {
  const node = useRef<HTMLDivElement>(null)
  const chart = useRef<ECharts>(null)
  const { channels, unit, guide } = VIEWS[view]
  const visible = channels.some(channel => test.series[channel].length > 0)

  useEffect(() => {
    if (!node.current) return
    const element = node.current
    const instance = init(element, undefined, { renderer: 'canvas' })
    chart.current = instance
    const resize = new ResizeObserver(() => instance.resize())
    resize.observe(element)
    return () => {
      resize.disconnect()
      instance.dispose()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    if (!chart.current) return
    const start = test.startedAt ?? 0
    const elapsed = Math.max(0, ...channels.flatMap(channel => test.series[channel].map(sample => (sample.at - start) / 1000)))
    const options: ChartOptions = {
      animation: false,
      grid: { top: 19, bottom: 28, left: 52, right: 19 },
      tooltip: {
        trigger: 'axis', renderMode: 'richText', valueFormatter: value => {
          const reading = Array.isArray(value) ? value[1] : value
          return typeof reading === 'number' ? `${formatReading(reading)} ${unit}` : 'N/A'
        },
        axisPointer: { type: 'line', lineStyle: { color: '#63758c', type: 'dashed' } },
        backgroundColor: '#101b2b', borderColor: '#27364b', textStyle: { color: '#e7edf6', fontSize: 11 },
      },
      xAxis: {
        type: 'value', min: 0, max: Math.max(20, Math.ceil(elapsed / 5) * 5), interval: Math.max(5, Math.ceil(elapsed / 25) * 5),
        axisLabel: { formatter: '{value}s', color: '#8293a9', fontFamily: 'IBM Plex Mono', fontSize: 10 },
        splitLine: { show: true, lineStyle: { color: '#1b2a3a' } },
        axisLine: { show: true, lineStyle: { color: '#334257' } },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'value', min: 0, max: visible ? undefined : guide, splitNumber: 4,
        interval: visible ? undefined : guide / 4, minInterval: 0.1, name: unit, nameGap: 6,
        nameTextStyle: { color: '#8293a9', fontFamily: 'IBM Plex Mono', fontSize: 10 },
        axisLabel: { color: '#8293a9', fontFamily: 'IBM Plex Mono', fontSize: 10 },
        splitLine: { lineStyle: { color: '#1e2c3d' } },
      },
      series: channels.map(channel => ({
        type: 'line', name: CHANNELS[channel].name,
        data: test.series[channel].map(({ at, value }) => [Math.max(0, (at - start) / 1000), value]),
        showSymbol: true, symbolSize: 4, smooth: false,
        lineStyle: { width: 1.65, color: CHANNELS[channel].color },
        itemStyle: { color: CHANNELS[channel].color },
      })),
    }
    chart.current.setOption(options, { notMerge: true })
  }, [test, channels, visible, unit, guide])

  return (
    <>
      <div className={expanded ? 'plot expanded' : 'plot'}>
        <div ref={node} className="plot-canvas" role="img" aria-label={`${VIEWS[view].label} by elapsed time in seconds`} />
        {!visible && <div className="plot-empty"><Radio size={15} /><span>{test.status === 'running' ? 'Waiting for the first sample' : 'No samples yet'}</span></div>}
      </div>
      <div className="plot-stats" role="table" aria-label={`${VIEWS[view].label} sample statistics`}>
        <div role="row" className="stats-head"><span role="columnheader">Channel</span><span role="columnheader">Current</span><span role="columnheader">Min</span><span role="columnheader">Max</span><span role="columnheader">Avg</span></div>
        {channels.map(channel => {
          const values = stats(test.series[channel])
          return <div role="row" key={channel}>
            <span role="cell" className="legend"><i style={{ background: CHANNELS[channel].color }} />{CHANNELS[channel].name}</span>
            {[values.latest, values.min, values.max, values.mean].map((value, index) => <span role="cell" key={index}>{formatReading(value)}</span>)}
          </div>
        })}
      </div>
    </>
  )
}

export function SignalChart({ test }: { test: TestState }) {
  const [view, setView] = useState<View>('throughput')
  const [expanded, setExpanded] = useState(false)
  return (
    <section className="panel signal-panel" id="signals" aria-labelledby="signals-heading">
      <div className="panel-heading">
        <h2 id="signals-heading"><Radio size={17} /> Live signal</h2>
        <div className="plot-actions">
          <div className="segmented" aria-label="Signal view">
            {(Object.keys(VIEWS) as View[]).map(key => (
              <button key={key} aria-pressed={key === view} onClick={() => setView(key)}>{VIEWS[key].label}</button>
            ))}
          </div>
          <button className="icon-button expand-button" onClick={() => setExpanded(true)} aria-label="Expand graph" title="Expand graph"><Expand size={15} /></button>
        </div>
      </div>
      <Plot test={test} view={view} />
      {expanded && <Dialog wide title={`${VIEWS[view].label} · ${VIEWS[view].unit}`} close={() => setExpanded(false)}>
        <Plot expanded test={test} view={view} />
      </Dialog>}
    </section>
  )
}

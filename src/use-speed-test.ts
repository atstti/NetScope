import SpeedTest from '@cloudflare/speedtest'
import type { BandwidthPoint, Results } from '@cloudflare/speedtest'
import type { TurnRequest } from '../electron/turn-config.mjs'
import { useEffect, useRef, useState } from 'react'
import { emptyTest, jitterSeries, numeric, PROFILES, readMetrics, TEST_SERVER, updateLatency } from './measurement'
import type { Mode, Series, TestError, TestPhase, TestState } from './measurement'

function bandwidthSamples(points: BandwidthPoint[]) {
  return points.flatMap(({ bps, measTime }) => {
    const at = measTime.getTime()
    return numeric(bps) === null || !Number.isFinite(at) ? [] : [{ at, value: bps / 1_000_000 }]
  }).sort((a, b) => a.at - b.at)
}

const MIN_BANDWIDTH_DURATION = 10

function hasEligibleBandwidth(points: BandwidthPoint[]) {
  return points.some(({ bps, duration }) => numeric(bps) !== null && bps > 0 && duration >= MIN_BANDWIDTH_DURATION)
}

function readSeries(results: Results, previous: Series, download: BandwidthPoint[], upload: BandwidthPoint[]): Series {
  const at = Date.now()
  const latency = updateLatency(previous.latency, results.getUnloadedLatencyPoints(), at)
  return {
    download: bandwidthSamples(download),
    upload: bandwidthSamples(upload),
    latency,
    jitter: jitterSeries(latency),
    downLoadedLatency: updateLatency(previous.downLoadedLatency, results.getDownLoadedLatencyPoints(), at),
    upLoadedLatency: updateLatency(previous.upLoadedLatency, results.getUpLoadedLatencyPoints(), at),
  }
}

type ActiveRun = {
  engine: SpeedTest
  model: TestState
  timeout: ReturnType<typeof setTimeout>
  issue?: TestError
  httpStatus?: number
}

function identifyError(message: string, httpStatus?: number): TestError {
  if (!navigator.onLine) return 'disconnected'
  if (httpStatus !== undefined) return 'api'
  if (/timed out|timeout|abort(?:test|request)|expired/i.test(message)) return 'timeout'
  if (/timing.allow.origin|no valid.+timing|resource timing|invalid response/i.test(message)) return 'api'
  return 'server'
}

function safeHeader(value: string | null) {
  return value?.trim().slice(0, 80) || 'N/A'
}

export function useSpeedTest() {
  const [test, setTest] = useState<TestState>(() => emptyTest('quick'))
  const [online, setOnline] = useState(() => navigator.onLine)
  const active = useRef<ActiveRun | null>(null)
  const metadata = useRef<AbortController | null>(null)

  function finish(run: ActiveRun, status: 'complete' | 'error' | 'cancelled', error?: TestError) {
    if (active.current !== run) return
    active.current = null
    clearTimeout(run.timeout)
    run.engine.pause()
    const lossStatus = run.model.packetLoss.status
    if (lossStatus === 'running') void window.netscope?.cancelPacketLoss().catch(() => {})
    if (lossStatus === 'running' || lossStatus === 'pending') {
      run.model = { ...run.model, packetLoss: { status: status === 'cancelled' ? 'cancelled' : 'skipped' } }
    }
    run.model = {
      ...run.model, status, error, httpStatus: run.httpStatus, endedAt: Date.now(),
    }
    const completed = run.model
    setTest(completed)
    if (status !== 'complete') return

    // Endpoint metadata is optional and fetched after timing-sensitive requests.
    const controller = new AbortController()
    metadata.current = controller
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)])
    void fetch(`${TEST_SERVER}/__down?bytes=0`, {
      signal, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
    }).then(response => {
      if (!response.ok || signal.aborted) return
      const { headers } = response
      const asn = headers.get('cf-meta-asn')
      const network = headers.get('cf-meta-asorganization') ?? (asn && /^\d+$/.test(asn) ? `AS${asn}` : null)
      const server = {
        colo: safeHeader(headers.get('cf-meta-colo')),
        ip: safeHeader(headers.get('cf-meta-ip')),
        network: safeHeader(network),
      }
      setTest(value => value === completed ? { ...value, server } : value)
    }).catch(() => {
      // An unavailable header or optional metadata request does not invalidate the test.
    }).finally(() => {
      if (metadata.current === controller) metadata.current = null
    })
  }

  function start(mode: Mode, turn: TurnRequest | null) {
    if (active.current) return
    metadata.current?.abort()
    if (!navigator.onLine) {
      setTest({ ...emptyTest(mode), status: 'error', error: 'offline' })
      return
    }
    const profile = PROFILES[mode]
    const model: TestState = {
      ...emptyTest(mode), status: 'running', startedAt: Date.now(),
      packetLoss: { status: turn ? 'pending' : 'disabled' },
    }
    let engine: SpeedTest
    try {
      engine = new SpeedTest({
        autoStart: false,
        measurementTargets: [TEST_SERVER],
        measurements: profile.measurements,
        includeCredentials: false,
        logAimApiUrl: null,
        logMeasurementApiUrl: null,
        abortRequestDuration: 10_000,
        bandwidthMinRequestDuration: MIN_BANDWIDTH_DURATION,
        bandwidthFinishRequestDuration: mode === 'quick' ? 650 : 1000,
        loadedLatencyMaxPoints: 1024,
      })
    } catch {
      setTest({ ...model, status: 'error', error: 'api', endedAt: Date.now() })
      return
    }

    const timeout = setTimeout(() => finish(run, 'error', 'timeout'), profile.timeoutMs)
    const run: ActiveRun = { engine, model, timeout }
    active.current = run
    const update = (patch: Partial<TestState>) => {
      run.model = { ...run.model, ...patch }
      setTest(run.model)
    }
    const publish = (results: Results) => {
      const download = results.getDownloadBandwidthPoints()
      const upload = results.getUploadBandwidthPoints()
      const series = readSeries(results, run.model.series, download, upload)
      const summary = results.getSummary()
      // The engine's percentile helper returns zero for an empty eligible set.
      // Preserve genuine zero latency while masking missing measurements.
      update({
        series,
        metrics: readMetrics({
          ...summary,
          download: hasEligibleBandwidth(download) ? summary.download : undefined,
          upload: hasEligibleBandwidth(upload) ? summary.upload : undefined,
          latency: series.latency.length ? summary.latency : undefined,
          jitter: series.jitter.length ? summary.jitter : undefined,
          downLoadedLatency: series.downLoadedLatency.length ? summary.downLoadedLatency : undefined,
          upLoadedLatency: series.upLoadedLatency.length ? summary.upLoadedLatency : undefined,
        }),
      })
    }

    engine.onPhaseChange = ({ measurementId, measurement }) => {
      if (active.current !== run) return
      update({ phase: measurement.type as TestPhase, step: measurementId + 1 })
    }
    engine.onResultsChange = () => {
      if (active.current === run) publish(engine.results)
    }
    engine.onError = (message, httpStatus) => {
      if (active.current !== run) return
      const issue = identifyError(message, httpStatus)
      run.issue ??= issue
      run.httpStatus ??= httpStatus
      if (issue === 'disconnected' || (httpStatus !== undefined && httpStatus >= 400)) {
        finish(run, 'error', issue)
      }
    }
    engine.onFinish = async results => {
      if (active.current !== run) return
      publish(results)
      const { download, upload, latency, jitter } = run.model.metrics
      const fewerMetrics = [download, upload, latency, jitter].some(value => value === null)
      const noMetrics = [download, upload, latency, jitter].every(value => value === null)
      if (fewerMetrics || results.raw.error) {
        finish(run, 'error', run.issue ?? (noMetrics ? 'server' : 'partial'))
        return
      }
      if (turn && window.netscope) {
        clearTimeout(run.timeout)
        update({ phase: 'packetLoss', packetLoss: { status: 'running' } })
        const packetLoss = await window.netscope.measurePacketLoss(turn)
          .catch(() => ({ status: 'relay' } as const))
        if (active.current !== run) return
        update({
          packetLoss,
          metrics: {
            ...run.model.metrics,
            packetLoss: packetLoss.status === 'complete' ? packetLoss.lost / packetLoss.sent * 100 : null,
          },
        })
      }
      finish(run, 'complete')
    }

    setTest(model)
    try {
      engine.play()
    } catch {
      finish(run, 'error', 'api')
    }
  }

  function cancel() {
    if (active.current) finish(active.current, 'cancelled')
  }

  useEffect(() => {
    const updateOnline = () => {
      setOnline(navigator.onLine)
      if (!navigator.onLine && active.current) finish(active.current, 'error', 'disconnected')
    }
    window.addEventListener('online', updateOnline)
    window.addEventListener('offline', updateOnline)
    return () => {
      window.removeEventListener('online', updateOnline)
      window.removeEventListener('offline', updateOnline)
      metadata.current?.abort()
      if (active.current) {
        const run = active.current
        active.current = null
        clearTimeout(run.timeout)
        run.engine.pause()
        if (run.model.packetLoss.status === 'running') {
          void window.netscope?.cancelPacketLoss().catch(() => {})
        }
      }
    }
  }, [])

  return { test, online, start, cancel }
}

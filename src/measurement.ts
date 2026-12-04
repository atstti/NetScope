import type { MeasurementConfig, MeasurementSummary } from '@cloudflare/speedtest'
import type { TurnResult } from '../electron/turn-config.mjs'

export const TEST_SERVER = 'https://speed.cloudflare.com'
export const RANGES = [100, 500, 1000, 2500, 5000, 10000] as const
export type MeterRange = typeof RANGES[number] | 'auto'
export type Mode = 'quick' | 'full'
export type Channel = 'download' | 'upload' | 'latency' | 'jitter' | 'downLoadedLatency' | 'upLoadedLatency'
export type Sample = { at: number; value: number }
export type Series = Record<Channel, Sample[]>
export type Metrics = Record<Channel | 'packetLoss' | 'bufferbloat', number | null>
export type TestPhase = 'latency' | 'download' | 'upload' | 'packetLoss'
export type PacketLoss = TurnResult | { status: 'disabled' | 'pending' | 'running' | 'skipped' }
export type TestStatus = 'ready' | 'running' | 'complete' | 'error' | 'cancelled'
export type TestError = 'offline' | 'disconnected' | 'server' | 'timeout' | 'api' | 'partial'
export type ServerInfo = { colo: string; ip: string; network: string }
export type TestState = {
  status: TestStatus
  error?: TestError
  httpStatus?: number
  mode: Mode
  phase: TestPhase
  step: number
  startedAt: number | null
  endedAt: number | null
  metrics: Metrics
  packetLoss: PacketLoss
  series: Series
  server: ServerInfo | null
}

type Profile = { label: string; description: string; timeoutMs: number; measurements: MeasurementConfig[] }
export const PROFILES: Record<Mode, Profile> = {
  quick: {
    label: 'Quick Test',
    description: 'Essential measurements',
    timeoutMs: 60_000,
    measurements: [
      { type: 'latency', numPackets: 8 },
      { type: 'download', bytes: 100_000, count: 3 },
      { type: 'download', bytes: 1_000_000, count: 3 },
      { type: 'download', bytes: 5_000_000, count: 1 },
      { type: 'upload', bytes: 100_000, count: 3 },
      { type: 'upload', bytes: 1_000_000, count: 3 },
    ],
  },
  full: {
    label: 'Full Test',
    description: 'Extended sample sizes',
    timeoutMs: 150_000,
    measurements: [
      { type: 'latency', numPackets: 20 },
      { type: 'download', bytes: 100_000, count: 5 },
      { type: 'download', bytes: 1_000_000, count: 5 },
      { type: 'download', bytes: 10_000_000, count: 4 },
      { type: 'download', bytes: 25_000_000, count: 3 },
      { type: 'download', bytes: 100_000_000, count: 2 },
      { type: 'upload', bytes: 100_000, count: 5 },
      { type: 'upload', bytes: 1_000_000, count: 5 },
      { type: 'upload', bytes: 10_000_000, count: 4 },
      { type: 'upload', bytes: 25_000_000, count: 3 },
    ],
  },
}

export function payloadMb(mode: Mode) {
  const bytes = PROFILES[mode].measurements.reduce((sum, config) => (
    'bytes' in config ? sum + config.bytes * config.count : sum
  ), 0)
  return Math.ceil(bytes / 1_000_000)
}

export function emptyTest(mode: Mode): TestState {
  return {
    status: 'ready', phase: 'latency', mode, step: 0,
    startedAt: null, endedAt: null, server: null, packetLoss: { status: 'disabled' },
    metrics: {
      download: null, upload: null, latency: null, jitter: null,
      downLoadedLatency: null, upLoadedLatency: null, packetLoss: null, bufferbloat: null,
    },
    series: { download: [], upload: [], latency: [], jitter: [], downLoadedLatency: [], upLoadedLatency: [] },
  }
}

export function numeric(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null
}

function mbps(bps: unknown) {
  const valid = numeric(bps)
  return valid === null ? null : valid / 1_000_000
}

export function readMetrics(summary: MeasurementSummary): Metrics {
  const latency = numeric(summary.latency)
  const downLoadedLatency = numeric(summary.downLoadedLatency)
  const upLoadedLatency = numeric(summary.upLoadedLatency)
  const loss = numeric(summary.packetLoss)
  const bufferbloat = latency === null || downLoadedLatency === null || upLoadedLatency === null
    ? null
    : Math.max(0, Math.max(downLoadedLatency, upLoadedLatency) - latency)
  return {
    download: mbps(summary.download), upload: mbps(summary.upload), latency,
    jitter: numeric(summary.jitter), downLoadedLatency, upLoadedLatency,
    packetLoss: loss !== null && loss <= 1 ? loss * 100 : null, bufferbloat,
  }
}

export function updateLatency(previous: Sample[], values: number[], at: number) {
  const valid = values.filter(value => numeric(value) !== null)
  const changedAt = valid.findIndex((value, i) => previous[i]?.value !== value)
  const preserved = changedAt === -1 ? valid.length : changedAt
  return previous.slice(0, preserved).concat(
    valid.slice(preserved).map(value => ({ at, value })),
  )
}

export function jitterSeries(samples: Sample[]) {
  return samples.slice(1).map((sample, i) => ({
    at: sample.at, value: Math.abs(sample.value - samples[i].value),
  }))
}

export function stats(samples: Sample[]) {
  if (!samples.length) return { latest: null, min: null, max: null, mean: null }
  const values = samples.map(({ value }) => value)
  return {
    latest: values.at(-1) ?? null,
    min: Math.min(...values),
    max: Math.max(...values),
    mean: values.reduce((sum, value) => sum + value, 0) / values.length,
  }
}

export function automaticRange(peak: number | null) {
  return peak === null ? 1000 : RANGES.find(range => range >= peak * 1.05) ?? 10000
}

export function formatReading(value: number | null, digits = 1) {
  return value === null ? 'N/A' : value.toLocaleString('en-US', {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  })
}

export function rangeLabel(range: number) {
  return range >= 1000 ? `${range / 1000} Gbps` : `${range} Mbps`
}

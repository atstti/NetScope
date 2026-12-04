import type { Metrics } from './measurement'

export const GRADES = ['EXCELLENT', 'GOOD', 'FAIR', 'POOR'] as const
export type Grade = typeof GRADES[number]
type QualityMetric = 'download' | 'upload' | 'latency' | 'jitter' | 'packetLoss' | 'bufferbloat'
type Thresholds = readonly [excellent: number, good: number, fair: number]
type Criterion = readonly [metric: QualityMetric, thresholds: Thresholds]

export const QUALITY_METRICS = {
  download: { label: 'Download', unit: 'Mbps', minimum: true },
  upload: { label: 'Upload', unit: 'Mbps', minimum: true },
  latency: { label: 'Idle latency', unit: 'ms', minimum: false },
  jitter: { label: 'Jitter', unit: 'ms', minimum: false },
  packetLoss: { label: 'Packet loss', unit: '%', minimum: false },
  bufferbloat: { label: 'Bufferbloat', unit: 'ms', minimum: false },
} satisfies Record<QualityMetric, { label: string; unit: string; minimum: boolean }>

type Profile = { id: string; label: string; criteria: readonly Criterion[] }
export const QUALITY_PROFILES = [
  { id: 'web', label: 'Web Browsing', criteria: [
    ['download', [25, 10, 3]], ['latency', [40, 80, 150]], ['packetLoss', [0, 1, 3]],
  ] },
  { id: 'hd', label: 'HD Streaming', criteria: [
    ['download', [15, 8, 5]], ['latency', [60, 120, 200]], ['packetLoss', [0, 1, 3]],
  ] },
  { id: '4k', label: '4K Streaming', criteria: [
    ['download', [40, 25, 15]], ['latency', [60, 120, 200]], ['packetLoss', [0, 1, 3]],
  ] },
  { id: '8k', label: '8K Streaming', criteria: [
    ['download', [120, 80, 50]], ['latency', [60, 120, 200]], ['packetLoss', [0, 1, 3]],
  ] },
  { id: 'gaming', label: 'Online Gaming', criteria: [
    ['download', [25, 10, 5]], ['upload', [10, 5, 2]], ['latency', [25, 50, 90]],
    ['jitter', [3, 8, 15]], ['packetLoss', [0, 1, 2]], ['bufferbloat', [15, 35, 70]],
  ] },
  { id: 'conference', label: 'Video Conference', criteria: [
    ['download', [15, 8, 4]], ['upload', [15, 8, 4]], ['latency', [40, 80, 150]],
    ['jitter', [5, 15, 30]], ['packetLoss', [0, 1, 3]], ['bufferbloat', [20, 50, 90]],
  ] },
  { id: 'broadcast', label: 'Live Broadcasting', criteria: [
    ['upload', [20, 12, 6]], ['latency', [35, 75, 140]], ['jitter', [5, 12, 25]],
    ['packetLoss', [0, 1, 2]], ['bufferbloat', [15, 40, 80]],
  ] },
  { id: 'rtmp', label: 'RTMP Streaming', criteria: [
    ['upload', [18, 10, 5]], ['latency', [60, 120, 200]], ['jitter', [8, 20, 35]],
    ['packetLoss', [0, 1, 3]], ['bufferbloat', [25, 55, 100]],
  ] },
  { id: 'srt', label: 'SRT Transmission', criteria: [
    ['upload', [25, 15, 8]], ['latency', [40, 90, 160]], ['jitter', [5, 15, 30]],
    ['packetLoss', [0, 1, 3]], ['bufferbloat', [15, 40, 80]],
  ] },
] as const satisfies readonly Profile[]

export function assessQuality(profile: Profile, metrics: Metrics | null) {
  const readings = profile.criteria.map(([metric, thresholds]) => {
    const value = metrics?.[metric] ?? null
    const { minimum } = QUALITY_METRICS[metric]
    const passing = value === null ? -1 : thresholds.findIndex(target => minimum ? value >= target : value <= target)
    const rank = value === null ? null : passing === -1 ? GRADES.length - 1 : passing
    return { metric, value, thresholds, rank, grade: rank === null ? null : GRADES[rank] }
  })
  const measured = readings.flatMap(reading => reading.rank === null ? [] : [reading.rank])
  const rank = measured.length ? Math.max(...measured) : null
  return { readings, measured: measured.length, grade: rank === null ? null : GRADES[rank] }
}

import assert from 'node:assert/strict'
import test from 'node:test'
import { automaticRange, emptyTest, formatReading, jitterSeries, payloadMb, readMetrics, stats, updateLatency } from '../src/measurement.ts'

test('missing data stays null and measured zero stays visible', () => {
  const summary = readMetrics({ latency: 0, jitter: 0, packetLoss: 0, download: NaN, upload: Infinity })
  assert.equal(summary.download, null)
  assert.equal(summary.upload, null)
  assert.equal(summary.latency, 0)
  assert.equal(summary.jitter, 0)
  assert.equal(summary.packetLoss, 0)
  assert.equal(summary.bufferbloat, null)
  assert.equal(formatReading(summary.packetLoss), '0.0')
  assert.equal(formatReading(summary.upload), 'N/A')
})

test('official results are converted without substituting for missing metrics', () => {
  const summary = readMetrics({ download: 510_500_000, upload: 7_200_000, latency: 12, downLoadedLatency: 32, upLoadedLatency: 55, packetLoss: 0.025 })
  assert.equal(summary.download, 510.5)
  assert.equal(summary.upload, 7.2)
  assert.equal(summary.bufferbloat, 43)
  assert.equal(summary.packetLoss, 2.5)
  assert.equal(summary.jitter, null)
  assert.equal(readMetrics({ latency: 32, downLoadedLatency: 26, upLoadedLatency: 19 }).bufferbloat, 0)
  assert.equal(readMetrics({ packetLoss: 1.2 }).packetLoss, null)
})

test('automatic range chooses available headroom and is capped at 10 Gbps', () => {
  assert.equal(automaticRange(null), 1000)
  assert.equal(automaticRange(0), 100)
  assert.equal(automaticRange(99), 500)
  assert.equal(automaticRange(510), 1000)
  assert.equal(automaticRange(2300), 2500)
  assert.equal(automaticRange(9900), 10000)
  assert.equal(automaticRange(17_000), 10000)
})

test('latency time and successive jitter are based on observed samples', () => {
  const previous = updateLatency([], [15], 1000)
  const current = updateLatency(previous, [15, 20, 17], 3000)
  assert.deepEqual(current, [{ at: 1000, value: 15 }, { at: 3000, value: 20 }, { at: 3000, value: 17 }])
  assert.deepEqual(updateLatency(current, [15], 5000), previous)
  assert.deepEqual(jitterSeries(current), [{ at: 3000, value: 5 }, { at: 3000, value: 3 }])
  assert.deepEqual(stats(current), { latest: 17, min: 15, max: 20, mean: 52 / 3 })
})

test('empty state and maximum configured payload match each mode', () => {
  assert.equal(emptyTest('quick').metrics.packetLoss, null)
  assert.deepEqual(stats([]), { latest: null, min: null, max: null, mean: null })
  assert.equal(payloadMb('quick'), 12)
  assert.equal(payloadMb('full'), 441)
})

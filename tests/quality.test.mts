import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyTest } from '../src/measurement.ts'
import { assessQuality, QUALITY_METRICS, QUALITY_PROFILES } from '../src/quality.ts'

const empty = emptyTest('quick').metrics
const web = QUALITY_PROFILES.find(profile => profile.id === 'web')!
const gaming = QUALITY_PROFILES.find(profile => profile.id === 'gaming')!

test('quality remains unrated without measurements and records missing criteria', () => {
  for (const profile of QUALITY_PROFILES) {
    assert.equal(assessQuality(profile, null).grade, null)
    assert.equal(assessQuality(profile, empty).measured, 0)
  }
  const provisional = assessQuality(web, { ...empty, download: 25, latency: 40 })
  assert.equal(provisional.grade, 'EXCELLENT')
  assert.equal(provisional.measured, 2)
  assert.equal(provisional.readings.find(reading => reading.metric === 'packetLoss')?.grade, null)
})

test('quality uses inclusive thresholds and the weakest measured criterion', () => {
  const healthy = { ...empty, download: 25, latency: 40, packetLoss: 0 }
  assert.deepEqual(assessQuality(web, healthy).readings.map(reading => reading.grade),
    ['EXCELLENT', 'EXCELLENT', 'EXCELLENT'])
  assert.equal(assessQuality(web, { ...healthy, latency: 80 }).grade, 'GOOD')
  assert.equal(assessQuality(web, { ...healthy, latency: 80.01 }).grade, 'FAIR')
  assert.equal(assessQuality(web, { ...healthy, download: 2.99 }).grade, 'POOR')
  assert.equal(assessQuality(web, { ...healthy, packetLoss: 4 }).grade, 'POOR')
  assert.equal(assessQuality(gaming, { ...healthy, jitter: 16 }).grade, 'POOR')
})

test('each quality profile has ordered thresholds and a distinct use case', () => {
  assert.equal(new Set(QUALITY_PROFILES.map(profile => profile.id)).size, 9)
  for (const { criteria } of QUALITY_PROFILES) {
    for (const [metric, [excellent, good, fair]] of criteria) {
      assert.ok(QUALITY_METRICS[metric].minimum ? excellent > good && good > fair : excellent < good && good < fair)
    }
  }
})

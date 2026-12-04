import { useState } from 'react'
import { Antenna, ChevronRight, Clapperboard, Gamepad2, Globe2, MonitorPlay, Signal, Tv, Video, Waves } from 'lucide-react'
import { formatReading } from '../measurement'
import type { TestState } from '../measurement'
import { assessQuality, GRADES, QUALITY_METRICS, QUALITY_PROFILES } from '../quality'
import type { Grade } from '../quality'
import { Dialog } from './Dialog'

const icons = { web: Globe2, hd: MonitorPlay, '4k': Tv, '8k': Clapperboard,
  gaming: Gamepad2, conference: Video, broadcast: Antenna, rtmp: Signal, srt: Waves }

function GradeLabel({ grade }: { grade: Grade | null }) {
  return <span className={`quality-grade ${grade?.toLowerCase() ?? 'unrated'}`}>{grade ?? 'N/A'}</span>
}

export function QualityPanel({ test }: { test: TestState }) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const assessments = QUALITY_PROFILES.map(profile => ({
    ...profile, Icon: icons[profile.id], ...assessQuality(profile, test.status === 'complete' ? test.metrics : null),
  }))
  const selected = assessments.find(profile => profile.id === selectedId)

  return (
    <section className="panel quality-panel" id="quality" aria-labelledby="quality-heading">
      <div className="panel-heading">
        <h2 id="quality-heading"><Signal size={18} /> Network quality</h2>
        <p className="quality-caption" role="status">
          {test.status === 'complete' ? 'Estimates from this test' : 'Complete a test to view ratings'}
        </p>
      </div>
      <ul className="quality-grid">
        {assessments.map(({ id, label, Icon, grade, measured, readings }) => (
          <li key={id}>
            <button type="button" className="quality-profile" aria-haspopup="dialog" onClick={() => setSelectedId(id)}>
              <Icon size={19} className="quality-icon" aria-hidden="true" />
              <span className="quality-profile-copy">
                <strong>{label}</strong>
                <span className="quality-profile-result">
                  <GradeLabel grade={grade} />
                  {measured > 0 && measured < readings.length && <small>Provisional · {measured}/{readings.length}</small>}
                </span>
              </span>
              <ChevronRight size={16} className="quality-arrow" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <p className="quality-footer">Ratings are estimates. Actual streaming quality also depends on the destination, encoder and network conditions.</p>
      {selected && <Dialog wide title={selected.label} close={() => setSelectedId(null)}>
        <div className="quality-summary">
          <GradeLabel grade={selected.grade} />
          <span>{selected.measured === 0 ? 'Complete a test to view this rating.' :
            `${selected.measured} of ${selected.readings.length} criteria measured${selected.measured < selected.readings.length ? ' · Provisional rating' : ''}`}</span>
        </div>
        <div className="quality-table-wrap">
          <table className="quality-table" aria-label={`${selected.label} thresholds`}>
            <thead><tr>
              <th scope="col">Metric</th><th scope="col">Measured</th>
              {GRADES.slice(0, -1).map(grade => <th scope="col" key={grade}>{grade}</th>)}
            </tr></thead>
            <tbody>{selected.readings.map(({ metric, value, thresholds, grade }) => {
              const { label, unit, minimum } = QUALITY_METRICS[metric]
              return <tr key={metric}>
                <th scope="row">{label}<small>{unit}</small></th>
                <td><strong>{formatReading(value, metric === 'packetLoss' ? 1 : 2)}</strong>{grade && <GradeLabel grade={grade} />}</td>
                {thresholds.map((threshold, index) => <td key={index}>{minimum ? '≥' : '≤'} {threshold}</td>)}
              </tr>
            })}</tbody>
          </table>
        </div>
        <p className="quality-method">The weakest measured criterion sets the rating. Values outside the FAIR threshold are POOR. Missing values are shown as N/A and can lower confidence.</p>
      </Dialog>}
    </section>
  )
}

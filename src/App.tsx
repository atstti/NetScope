import { lazy, Suspense, useEffect, useState } from 'react'
import {
  Activity, ArrowDown, ArrowUp, AudioLines, CircleHelp, Cloud, Cpu, Gauge as GaugeIcon,
  Globe2, LayoutDashboard, Play, Radio, Settings2, ShieldCheck, SlidersHorizontal, Square,
  TriangleAlert, Waves, Wifi, WifiOff,
} from 'lucide-react'
import { Dialog } from './components/Dialog'
import { Gauge } from './components/Gauge'
import { automaticRange, formatReading, payloadMb, PROFILES, rangeLabel, RANGES, stats } from './measurement'
import type { MeterRange, Mode, TestError, TestState } from './measurement'
import { useSpeedTest } from './use-speed-test'

const SignalChart = lazy(() => import('./components/SignalChart').then(module => ({ default: module.SignalChart })))

const ERRORS: Record<TestError, { title: string; action: string }> = {
  offline: { title: 'Device is offline', action: 'Reconnect to Wi-Fi or Ethernet and start a new test.' },
  disconnected: { title: 'Connection interrupted', action: 'Reconnect to the network and run the test again.' },
  server: { title: 'Cloudflare edge unreachable', action: 'Check internet access and proxy settings, then try again.' },
  timeout: { title: 'Measurement timed out', action: 'Check your connection or run a Quick Test.' },
  api: { title: 'Measurement API error', action: 'Retry the test. Check HTTPS access to speed.cloudflare.com if the error persists.' },
  partial: { title: 'Incomplete measurement', action: 'Some samples could not be measured. Re-run the test or select Full Test for larger samples.' },
}

const STATUS = {
  ready: 'Standby', running: 'Measuring', complete: 'Complete', error: 'Interrupted', cancelled: 'Cancelled',
}
const PHASE = { latency: 'Measuring idle latency', download: 'Measuring download', upload: 'Measuring upload' }
type DialogKind = 'consent' | 'settings' | 'privacy'
type Preferences = { range: MeterRange; animation: boolean }

function preferences(): Preferences {
  const defaults: Preferences = { range: 'auto', animation: true }
  try {
    const value = JSON.parse(localStorage.getItem('netscope.display') ?? '{}')
    const exists = RANGES.some(range => range === value?.range)
    return { range: exists ? value.range : 'auto', animation: value?.animation !== false }
  } catch {
    return defaults
  }
}

function MetricCard({ label, value, unit, tone, icon: Icon }: {
  label: string; value: number | null; unit: string; tone: string; icon: typeof ArrowDown
}) {
  return (
    <div className={`metric ${tone}`}>
      <span className="metric-label"><Icon size={15} aria-hidden="true" /> {label}</span>
      <div className="metric-reading"><strong className={value === null ? 'empty-reading' : ''}>{formatReading(value)}</strong><span>{unit}</span></div>
    </div>
  )
}

function MetricsPanel({ test }: { test: TestState }) {
  const { metrics } = test
  return (
    <section className="panel metrics-panel" aria-labelledby="metrics-heading">
      <div className="panel-heading">
        <h2 id="metrics-heading"><Activity size={17} /> Network metrics</h2>
        <span className="panel-note">CLOUDFLARE EDGE</span>
      </div>
      <div className="metrics-grid">
        <MetricCard label="Download" value={metrics.download} unit="Mbps" tone="cyan" icon={ArrowDown} />
        <MetricCard label="Upload" value={metrics.upload} unit="Mbps" tone="violet" icon={ArrowUp} />
        <MetricCard label="Idle latency" value={metrics.latency} unit="ms" tone="green" icon={Activity} />
        <MetricCard label="Jitter" value={metrics.jitter} unit="ms" tone="amber" icon={Waves} />
      </div>
      <div className="detail-heading">Connection diagnostics</div>
      <dl className="diagnostics">
        <div><dt>Download loaded latency</dt><dd>{metricWithUnit(metrics.downLoadedLatency, 'ms')}</dd></div>
        <div><dt>Upload loaded latency</dt><dd>{metricWithUnit(metrics.upLoadedLatency, 'ms')}</dd></div>
        <div><dt>Bufferbloat</dt><dd>{metricWithUnit(metrics.bufferbloat, 'ms')}</dd></div>
        <div><dt>Packet loss <span title="A configured TURN relay is required" aria-label="A configured TURN relay is required"><CircleHelp size={13} /></span></dt><dd>{metricWithUnit(metrics.packetLoss, '%')}</dd></div>
      </dl>
    </section>
  )
}

function metricWithUnit(value: number | null, unit: string) {
  return value === null ? 'N/A' : `${formatReading(value)} ${unit}`
}

function PrivacyDetails() {
  return (
    <div className="privacy-details">
      <div><Globe2 size={19} /><p><strong>Cloudflare connection</strong>Latency, download and upload requests go to speed.cloudflare.com. Cloudflare receives your public IP address and handles request data under its privacy policy.</p></div>
      <div><ShieldCheck size={19} /><p><strong>Results stay in NetScope</strong>NetScope disables automatic result reporting. This version keeps test results and any available IP or network metadata in memory for the current session. Display preferences are stored on this device.</p></div>
    </div>
  )
}

export function App() {
  const { test, online, start, cancel } = useSpeedTest()
  const [mode, setMode] = useState<Mode>('quick')
  const [dialog, setDialog] = useState<DialogKind | null>(null)
  const [prefs, setPrefs] = useState(preferences)
  const [reducedMotion, setReducedMotion] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [version, setVersion] = useState(__NETSCOPE_VERSION__)
  const [navigation, setNavigation] = useState<'overview' | 'signals'>('overview')
  const [pickedDirection, setDirection] = useState<'download' | 'upload'>('download')

  useEffect(() => {
    void window.netscope?.version().then(setVersion).catch(() => {})
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setReducedMotion(media.matches)
    media.addEventListener('change', change)
    return () => media.removeEventListener('change', change)
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem('netscope.display', JSON.stringify(prefs))
    } catch {
      // Display preferences remain usable if storage is unavailable.
    }
  }, [prefs])

  const busy = test.status === 'running'
  const complete = test.status === 'complete'
  const direction = busy ? (test.phase === 'upload' ? 'upload' : 'download') : pickedDirection
  const aggregate = stats(test.series[direction])
  const reading = complete ? test.metrics[direction] : aggregate.latest
  const range = prefs.range === 'auto' ? automaticRange(aggregate.max ?? reading) : prefs.range
  const error = test.error ? ERRORS[test.error] : null
  const hasResult = test.endedAt !== null && (complete || Object.values(test.metrics).some(value => value !== null))
  const animate = prefs.animation && !reducedMotion
  const goTo = (target: 'overview' | 'signals') => {
    setNavigation(target)
    document.getElementById(target)?.scrollIntoView({ behavior: animate ? 'smooth' : 'instant', block: 'start' })
  }

  return (
    <div className={animate ? 'shell' : 'shell reduce-motion'}>
      <aside className="sidebar">
        <div className="brand">
          <img src={import.meta.env.BASE_URL + 'icon.png'} width="42" height="42" alt="" />
          <div><strong>NetScope<span>.</span></strong><small>NETWORK ANALYZER</small></div>
        </div>
        <div className="side-group">
          <div className="side-caption">Workspace</div>
          <nav aria-label="Workspace">
            <button className={navigation === 'overview' ? 'side-link selected' : 'side-link'} aria-current={navigation === 'overview' ? 'location' : undefined} onClick={() => goTo('overview')}><LayoutDashboard size={17} /> Overview</button>
            <button className={navigation === 'signals' ? 'side-link selected' : 'side-link'} aria-current={navigation === 'signals' ? 'location' : undefined} onClick={() => goTo('signals')}><AudioLines size={17} /> Live signal</button>
          </nav>
        </div>
        <div className="side-group settings-side">
          <div className="side-caption">Application</div>
          <nav aria-label="Application">
            <button className="side-link" onClick={() => setDialog('settings')}><Settings2 size={17} /> Settings</button>
            <button className="side-link" onClick={() => setDialog('privacy')}><ShieldCheck size={17} /> Privacy</button>
          </nav>
        </div>
        <div className="side-bottom">
          <div className="backend"><Cloud size={19} /><div><strong>Cloudflare</strong><small>Measurement engine</small></div></div>
          <div className="signature"><span>ai_atsushi</span><span>v{version}</span></div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="console-label"><Cpu size={16} /> Measurement console</div>
          <div className="topbar-right">
            <span className={online ? 'top-status connected' : 'top-status offline'} title="Local network interface status" role="status">
              {online ? <Wifi size={16} /> : <WifiOff size={16} />}{online ? 'Link active' : 'Offline'}
            </span>
            <span className={`top-status session-status ${test.status}`} role="status"><i />{STATUS[test.status]}</span>
            <button className="icon-button top-settings" aria-label="Display settings" title="Display settings" onClick={() => setDialog('settings')}><SlidersHorizontal size={18} /></button>
          </div>
        </header>
        <main className="main-content" id="overview">
          <div className="page-heading">
            <div>
              <h1>Network analyzer</h1>
              <p>Professional Network Analyzer</p>
            </div>
            <div className="mode-group" aria-label="Test mode">
              {(Object.keys(PROFILES) as Mode[]).map(key => (
                <button key={key} title={PROFILES[key].description} aria-pressed={mode === key} disabled={busy} onClick={() => setMode(key)}>
                  {PROFILES[key].label}<small>≤ {payloadMb(key)} MB*</small>
                </button>
              ))}
            </div>
          </div>
          <div className="instrument-grid">
            <section className="panel meter-panel" aria-labelledby="meter-heading">
              <div className="panel-heading">
                <h2 id="meter-heading"><GaugeIcon size={18} /> Speed meter</h2>
                <div className="range-control">
                  <select aria-label="Meter range" value={prefs.range} onChange={event => setPrefs({ ...prefs, range: event.target.value === 'auto' ? 'auto' : Number(event.target.value) as MeterRange })}>
                    <option value="auto">Auto range</option>
                    {RANGES.map(value => <option key={value} value={value}>{rangeLabel(value)}</option>)}
                  </select>
                </div>
              </div>
              <Gauge reading={reading} range={range} direction={direction} animate={animate}
                measuring={busy && test.phase !== 'latency'} completed={complete} />
              <div className="gauge-controls">
                <div className="direction-toggle segmented" aria-label="Meter direction">
                  <button className="cyan" disabled={busy} aria-pressed={direction === 'download'} onClick={() => setDirection('download')}><ArrowDown size={14} /> Download</button>
                  <button className="violet" disabled={busy} aria-pressed={direction === 'upload'} onClick={() => setDirection('upload')}><ArrowUp size={14} /> Upload</button>
                </div>
                <span className="meter-range">{rangeLabel(range)} SCALE</span>
              </div>
              <div className="meter-footer">
                <div className="run-status" aria-live="polite">
                  <strong>{busy ? PHASE[test.phase] : complete ? 'Measurement complete' : test.status === 'cancelled' ? 'Measurement cancelled' : error ? 'Ready to retry' : 'Ready to measure'}</strong>
                  <span>{busy ? `Step ${test.step} of ${PROFILES[test.mode].measurements.length}` : complete && test.endedAt !== null ? new Date(test.endedAt).toLocaleString() : 'Cloudflare edge network'}</span>
                </div>
                {busy ? (
                  <button className="run-button stop" onClick={cancel}><Square size={15} fill="currentColor" /> Stop test</button>
                ) : (
                  <button className="run-button" onClick={() => setDialog('consent')}><Play size={16} fill="currentColor" /> {error ? 'Retry test' : 'Start test'}</button>
                )}
              </div>
            </section>
            <MetricsPanel test={test} />
          </div>

          {error && <div className="error-notice" role="alert"><TriangleAlert size={20} /><div><strong>{error.title}{test.httpStatus ? ` (HTTP ${test.httpStatus})` : ''}</strong><span>{error.action}</span></div></div>}
          <Suspense fallback={<div className="panel signal-panel signal-loading" role="status">Loading live signal…</div>}>
            <SignalChart test={test} />
          </Suspense>
          <section className="panel session-panel" aria-label="Session information">
            <div><span>Edge location</span><strong>{test.server?.colo ?? 'N/A'}</strong></div>
            <div><span>Public IP</span><strong>{test.server?.ip ?? 'N/A'}</strong></div>
            <div><span>ISP / ASN</span><strong>{test.server?.network ?? 'N/A'}</strong></div>
            <div><span>Measured at</span><strong>{hasResult && test.endedAt !== null ? new Date(test.endedAt).toLocaleString() : 'N/A'}</strong></div>
          </section>
          <footer className="workspace-footer"><span>* Maximum configured test payload. Network overhead is additional.</span><span><Radio size={13} /> Live samples</span></footer>
        </main>
      </div>
      {dialog === 'privacy' && <Dialog title="Privacy and data" close={() => setDialog(null)}><PrivacyDetails /><div className="dialog-actions"><button className="secondary-button" onClick={() => setDialog(null)}>Close</button></div></Dialog>}
      {dialog === 'consent' && (
        <Dialog title={`Start ${PROFILES[mode].label}`} close={() => setDialog(null)}>
          <div className="consent-usage"><Activity size={17} /><strong>Up to {payloadMb(mode)} MB</strong><span>Test payload, plus network overhead</span></div>
          <PrivacyDetails />
          <div className="dialog-actions">
            <button className="secondary-button" autoFocus onClick={() => setDialog(null)}>Cancel</button>
            <button className="run-button" onClick={() => { setDialog(null); setDirection('download'); start(mode) }}><Play size={15} fill="currentColor" /> Start measurement</button>
          </div>
        </Dialog>
      )}
      {dialog === 'settings' && (
        <Dialog title="Display settings" close={() => setDialog(null)}>
          <div className="settings-form">
            <label><span><strong>Meter range</strong><small>Auto range follows measured sample speeds.</small></span><select value={prefs.range} onChange={event => setPrefs({ ...prefs, range: event.target.value === 'auto' ? 'auto' : Number(event.target.value) as MeterRange })}>
              <option value="auto">Auto range</option>
              {RANGES.map(value => <option key={value} value={value}>{rangeLabel(value)}</option>)}
            </select></label>
            <label><span><strong>Meter animation</strong><small>{reducedMotion ? 'System reduced motion is active.' : 'Smooth transitions between samples.'}</small></span><input type="checkbox" checked={prefs.animation} onChange={event => setPrefs({ ...prefs, animation: event.target.checked })} /></label>
          </div>
          <div className="dialog-actions"><button className="secondary-button" onClick={() => setDialog(null)}>Done</button></div>
        </Dialog>
      )}
    </div>
  )
}

import { useState } from 'react'
import { turnRequest } from '../../electron/turn-config.mjs'
import type { TurnRequest } from '../../electron/turn-config.mjs'

export type TurnSettingsValue = TurnRequest & { enabled: boolean }
const storageKey = 'netscope.turn'

export function loadTurnSettings(): TurnSettingsValue {
  const defaults = { enabled: false, endpoint: '', relay: '', accessToken: '' }
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const saved = turnRequest({ ...value, accessToken: '' })
    return saved ? { ...saved, enabled: value.enabled === true } : defaults
  } catch {
    return defaults
  }
}

export function saveTurnSettings({ enabled, endpoint, relay }: TurnSettingsValue) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ enabled, endpoint, relay }))
  } catch {
    // The settings remain available for this session.
  }
}

export function TurnSettings({ value, save, close }: {
  value: TurnSettingsValue
  save: (value: TurnSettingsValue) => void
  close: () => void
}) {
  const [draft, setDraft] = useState(value)
  const [problem, setProblem] = useState('')
  const desktop = Boolean(window.netscope)

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const request = turnRequest({
      endpoint: draft.endpoint.trim(), relay: draft.relay.trim(), accessToken: draft.accessToken.trim(),
    })
    if (!request && (draft.enabled || draft.endpoint.trim())) {
      setProblem('Enter an HTTPS credentials URL without a query or fragment and a UDP relay such as turn.cloudflare.com:3478.')
      return
    }
    save({ ...(request ?? { endpoint: '', relay: '', accessToken: '' }), enabled: draft.enabled })
  }

  return (
    <form className="turn-form" onSubmit={submit}>
      {!desktop && <p className="turn-hint">Packet loss testing is available in the desktop app.</p>}
      <label className="turn-toggle">
        <span><strong>Measure packet loss</strong><small>Runs after Quick or Full Test with an authenticated UDP relay.</small></span>
        <input type="checkbox" checked={draft.enabled} disabled={!desktop}
          onChange={event => setDraft({ ...draft, enabled: event.target.checked })} />
      </label>
      <label className="turn-field">
        <span>Credentials URL</span>
        <input type="url" spellCheck={false} value={draft.endpoint} disabled={!desktop} required={draft.enabled}
          placeholder="https://your-server.example/turn-credentials"
          onChange={event => setDraft({ ...draft, endpoint: event.target.value })} />
      </label>
      <label className="turn-field">
        <span>TURN relay <small>Optional when supplied by the endpoint</small></span>
        <input type="text" spellCheck={false} value={draft.relay} disabled={!desktop}
          placeholder="turn.cloudflare.com:3478"
          onChange={event => setDraft({ ...draft, relay: event.target.value })} />
      </label>
      <label className="turn-field">
        <span>Endpoint access token <small>Optional, current session only</small></span>
        <input type="password" autoComplete="off" value={draft.accessToken} disabled={!desktop}
          onChange={event => setDraft({ ...draft, accessToken: event.target.value })} />
      </label>
      <p className="turn-hint">Use an endpoint that issues temporary TURN credentials. Keep the Cloudflare TURN key on your server.</p>
      {problem && <p className="turn-problem" role="alert">{problem}</p>}
      <div className="dialog-actions">
        <button type="button" className="secondary-button" onClick={close}>Cancel</button>
        <button type="submit" className="run-button" disabled={!desktop}>Save TURN settings</button>
      </div>
    </form>
  )
}

import { useState } from 'react'
import { cloudflareTurnKey, turnRequest } from '../../electron/turn-config.mjs'
import type { TurnEndpoint, TurnKeyInfo } from '../../electron/turn-config.mjs'

export type TurnSettingsValue = TurnEndpoint & { enabled: boolean; provider: 'cloudflare' | 'endpoint' }
const storageKey = 'netscope.turn'
const emptyEndpoint = { endpoint: '', relay: '', accessToken: '' }
const defaults: TurnSettingsValue = { ...emptyEndpoint, enabled: false, provider: 'cloudflare' }

export function loadTurnSettings(): TurnSettingsValue {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
    const saved = turnRequest({ ...value, accessToken: '' })
    const provider = value?.provider === 'cloudflare' || (!saved && value?.provider !== 'endpoint')
      ? 'cloudflare' : 'endpoint'
    return { ...(saved ?? emptyEndpoint), enabled: value?.enabled === true, provider }
  } catch {
    return defaults
  }
}

export function saveTurnSettings({ provider, enabled, endpoint, relay }: TurnSettingsValue) {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ provider, enabled, endpoint, relay }))
  } catch {
    // The settings remain available for this session.
  }
}

export function TurnSettings({ value, storedKey, updateKey, save, close }: {
  value: TurnSettingsValue
  storedKey: TurnKeyInfo | null
  updateKey: (info: TurnKeyInfo | null) => void
  save: (value: TurnSettingsValue) => void
  close: () => void
}) {
  const [draft, setDraft] = useState(value)
  const [editedId, setEditedId] = useState<string | null>(null)
  const [secret, setSecret] = useState('')
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)
  const bridge = window.netscope
  const keyId = editedId ?? storedKey?.id ?? ''
  const usesCloudflare = draft.provider === 'cloudflare'

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!bridge || saving) return
    setProblem('')

    if (!usesCloudflare) {
      const request = turnRequest({
        endpoint: draft.endpoint.trim(), relay: draft.relay.trim(), accessToken: draft.accessToken.trim(),
      })
      if (!request && (draft.enabled || draft.endpoint.trim())) {
        setProblem('Enter an HTTPS credentials URL and, if needed, a UDP relay such as turn.cloudflare.com:3478.')
        return
      }
      save({ ...draft, ...(request ?? emptyEndpoint) })
      return
    }

    if (secret.trim()) {
      const key = cloudflareTurnKey({ id: keyId, secret })
      if (!key) {
        setProblem('Enter the Key ID and Secret from the same Cloudflare Realtime TURN key.')
        return
      }

      setSaving(true)
      try {
        updateKey(await bridge.saveTurnKey(key))
        setSecret('')
      } catch {
        setProblem('Could not save the TURN key. Try again.')
        return
      } finally {
        setSaving(false)
      }
    } else if (keyId.trim() !== (storedKey?.id ?? '') || (draft.enabled && !storedKey)) {
      setProblem('Enter the Key ID and Secret from your Cloudflare Realtime TURN key.')
      return
    }

    save(draft)
  }

  async function forget() {
    if (!bridge || saving) return
    setSaving(true)
    setProblem('')
    try {
      await bridge.forgetTurnKey()
      updateKey(null)
      setEditedId('')
      setSecret('')
      setDraft({ ...draft, enabled: false })
    } catch {
      setProblem('Could not remove the saved TURN key. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="turn-form" onSubmit={submit}>
      {!bridge && <p className="turn-hint">Packet loss testing is available in the desktop app.</p>}
      <label className="turn-toggle">
        <span><strong>Measure packet loss</strong><small>Runs after Quick or Full Test with an authenticated UDP relay.</small></span>
        <input type="checkbox" checked={draft.enabled} disabled={!bridge || saving}
          onChange={event => setDraft({ ...draft, enabled: event.target.checked })} />
      </label>
      <div className="segmented turn-method" role="group" aria-label="TURN credential source">
        <button type="button" aria-pressed={usesCloudflare} disabled={!bridge || saving}
          onClick={() => { setProblem(''); setDraft({ ...draft, provider: 'cloudflare' }) }}>Cloudflare key</button>
        <button type="button" aria-pressed={!usesCloudflare} disabled={!bridge || saving}
          onClick={() => { setProblem(''); setDraft({ ...draft, provider: 'endpoint' }) }}>Credentials URL</button>
      </div>
      {usesCloudflare ? <>
        <label className="turn-field">
          <span>TURN Key ID</span>
          <input type="text" spellCheck={false} autoComplete="off" value={keyId} disabled={!bridge || saving}
            onChange={event => setEditedId(event.target.value)} />
        </label>
        <label className="turn-field">
          <span>TURN Key Secret</span>
          <input type="password" autoComplete="off" value={secret} disabled={!bridge || saving}
            placeholder={storedKey?.id === keyId ? 'Saved secret' : undefined}
            onChange={event => setSecret(event.target.value)} />
        </label>
        {storedKey ? <div className="turn-details">
          <p>{storedKey.persistent ? 'Key saved with system encryption.' : 'Key saved for this session.'}</p>
          <button type="button" className="secondary-button details-button" disabled={saving} onClick={forget}>Forget key</button>
        </div> : <p className="turn-hint">Use the Key ID and Secret from your Cloudflare Realtime TURN dashboard. NetScope requests temporary credentials when a test runs.</p>}
      </> : <>
        <label className="turn-field">
          <span>Credentials URL</span>
          <input type="url" spellCheck={false} value={draft.endpoint} disabled={!bridge || saving} required={draft.enabled}
            placeholder="https://your-server.example/turn-credentials"
            onChange={event => setDraft({ ...draft, endpoint: event.target.value })} />
        </label>
        <label className="turn-field">
          <span>TURN relay <small>Optional when supplied by the endpoint</small></span>
          <input type="text" spellCheck={false} value={draft.relay} disabled={!bridge || saving}
            placeholder="turn.cloudflare.com:3478"
            onChange={event => setDraft({ ...draft, relay: event.target.value })} />
        </label>
        <label className="turn-field">
          <span>Endpoint access token <small>Optional, current session only</small></span>
          <input type="password" autoComplete="off" value={draft.accessToken} disabled={!bridge || saving}
            onChange={event => setDraft({ ...draft, accessToken: event.target.value })} />
        </label>
      </>}
      {problem && <p className="turn-problem" role="alert">{problem}</p>}
      <div className="dialog-actions">
        <button type="button" className="secondary-button" disabled={saving} onClick={close}>Cancel</button>
        <button type="submit" className="run-button" disabled={!bridge || saving}>
          {saving ? 'Saving…' : 'Save TURN settings'}
        </button>
      </div>
    </form>
  )
}

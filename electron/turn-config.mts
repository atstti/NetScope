export type TurnRequest = { endpoint: string; relay: string; accessToken: string }
export type TurnCredentials = { server: string; username: string; credential: string }
export type TurnResult = { status: 'complete'; sent: number; lost: number } |
  { status: 'credentials' | 'relay' | 'timeout' | 'cancelled' }

export function turnRelay(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = /^(\[[\da-f:.]+\]|[a-z\d.-]+)(?::(\d{1,5}))?$/i.exec(value.trim())
  if (!match) return null
  const port = match[2] === undefined ? 3478 : Number(match[2])
  if (port < 1 || port > 65535) return null
  try {
    const { hostname } = new URL(`http://${match[1]}`)
    if (!hostname || hostname === '.') return null
    return `${hostname}:${port}`
  } catch {
    return null
  }
}

export function turnRequest(value: unknown): TurnRequest | null {
  if (!value || typeof value !== 'object') return null
  const { endpoint, relay, accessToken } = value as Record<string, unknown>
  if (typeof endpoint !== 'string' || endpoint.length > 2048 || typeof relay !== 'string' ||
      typeof accessToken !== 'string' || accessToken.length > 4096 || /[^\x21-\x7e]/.test(accessToken)) return null
  const server = relay ? turnRelay(relay) : ''
  if (server === null) return null
  try {
    const url = new URL(endpoint)
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) return null
    return { endpoint: url.href, relay: server, accessToken }
  } catch {
    return null
  }
}

function udpRelay(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = /^turn:([^?]+)(?:\?transport=udp)?$/i.exec(value)
  return match ? turnRelay(match[1]) : null
}

function turnCredentialsFromEntry(value: unknown, requestedRelay: string): TurnCredentials | null {
  if (!value || typeof value !== 'object') return null
  const { username, credential, server, urls, error } = value as Record<string, unknown>
  if (error || typeof username !== 'string' || !username.trim() || username.length > 512 ||
      typeof credential !== 'string' || !credential.trim() || credential.length > 4096) return null
  const relay = requestedRelay || turnRelay(server) ||
    (Array.isArray(urls) ? urls.map(udpRelay).find(Boolean) : null)
  return relay ? { username, credential, server: relay } : null
}

export function turnCredentials(value: unknown, requestedRelay: string): TurnCredentials | null {
  if (!value || typeof value !== 'object') return null
  const { iceServers, error } = value as Record<string, unknown>
  if (error) return null
  const entries = Array.isArray(iceServers) ? iceServers : [iceServers ?? value]
  for (const entry of entries) {
    const credentials = turnCredentialsFromEntry(entry, requestedRelay)
    if (credentials) return credentials
  }
  return null
}

export function turnResult(value: unknown): TurnResult {
  if (value && typeof value === 'object') {
    const { status, sent, lost } = value as Record<string, unknown>
    if (status === 'timeout') return { status }
    if (status === 'complete' && typeof sent === 'number' && typeof lost === 'number' &&
        Number.isSafeInteger(sent) && Number.isSafeInteger(lost) && sent > 0 && sent <= 10_000 &&
        lost >= 0 && lost <= sent) return { status, sent, lost }
  }
  return { status: 'relay' }
}

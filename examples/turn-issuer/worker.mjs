const CONTENT_HEADERS = { 'Cache-Control': 'no-store' }

function fail(error, status) {
  return Response.json({ error }, { status, headers: CONTENT_HEADERS })
}

async function sameToken(value, expected) {
  const encode = new TextEncoder()
  const [actualHash, expectedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', encode.encode(value)),
    crypto.subtle.digest('SHA-256', encode.encode(expected)),
  ])
  const actualBytes = new Uint8Array(actualHash)
  const expectedBytes = new Uint8Array(expectedHash)
  let difference = 0
  for (let index = 0; index < actualBytes.length; index += 1) {
    difference |= actualBytes[index] ^ expectedBytes[index]
  }
  return difference === 0
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== '/turn-credentials') return fail('Not found', 404)
    if (request.method !== 'GET') return fail('Use GET', 405)
    const { NETSCOPE_ACCESS_TOKEN, TURN_KEY_ID, TURN_KEY_API_TOKEN } = env
    if (!NETSCOPE_ACCESS_TOKEN || !TURN_KEY_ID || !TURN_KEY_API_TOKEN) {
      return fail('Credential issuer unavailable', 503)
    }
    const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!token || !(await sameToken(token, NETSCOPE_ACCESS_TOKEN))) return fail('Unauthorized', 401)

    try {
      const turn = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(TURN_KEY_ID)}/credentials/generate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${TURN_KEY_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ttl: 300 }),
        redirect: 'error',
        signal: AbortSignal.timeout(4000),
      })
      if (!turn.ok) return fail('Credential issuer unavailable', 502)
      const { iceServers } = await turn.json()
      if (!iceServers?.username || !iceServers?.credential) return fail('Credential issuer unavailable', 502)
      const urls = (Array.isArray(iceServers.urls) ? iceServers.urls : [iceServers.urls])
        .filter(url => typeof url === 'string' && /^turn:[^?]+(?:\?transport=udp)?$/i.test(url))
      if (!urls.length) return fail('UDP relay unavailable', 502)
      return Response.json({
        username: iceServers.username, credential: iceServers.credential, urls,
      }, { headers: CONTENT_HEADERS })
    } catch {
      return fail('Credential issuer unavailable', 502)
    }
  },
}

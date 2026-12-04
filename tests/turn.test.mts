import assert from 'node:assert/strict'
import test from 'node:test'
import { cloudflareTurnEndpoint, cloudflareTurnKey, turnCredentials, turnRelay, turnRequest, turnResult } from '../electron/turn-config.mts'
import issuer from '../examples/turn-issuer/worker.mjs'

test('a Cloudflare TURN key always targets the official credential API', () => {
  const key = cloudflareTurnKey({ id: ' key-fixture ', secret: ' fixture-secret ' })
  assert.deepEqual(key, { id: 'key-fixture', secret: 'fixture-secret' })
  assert.equal(cloudflareTurnEndpoint(key.id),
    'https://rtc.live.cloudflare.com/v1/turn/keys/key-fixture/credentials/generate-ice-servers')
  assert.equal(cloudflareTurnKey({ id: '../key', secret: 'fixture-secret' }), null)
  assert.equal(cloudflareTurnKey({ id: 'key', secret: 'fixture\nsecret' }), null)
})

test('the credential request accepts HTTPS and validates the optional UDP relay', () => {
  assert.deepEqual(turnRequest({
    endpoint: 'https://issuer.example/turn-credentials',
    relay: '[2001:db8::1]:443',
    accessToken: 'fixture-token',
  }), {
    endpoint: 'https://issuer.example/turn-credentials',
    relay: '[2001:db8::1]:443',
    accessToken: 'fixture-token',
  })
  for (const endpoint of ['http://issuer.example', 'https://u:p@issuer.example',
    'https://issuer.example/?key=token', 'https://issuer.example/#fragment']) {
    assert.equal(turnRequest({ endpoint, relay: '', accessToken: '' }), null)
  }
  assert.equal(turnRelay('turn:relay.example:3478?transport=tcp'), null)
  assert.equal(turnRelay('relay.example:65536'), null)
  assert.equal(turnRelay('relay.example'), 'relay.example:3478')
  assert.equal(turnRequest({ endpoint: 'https://issuer.example', relay: '', accessToken: 'test\nnext' }), null)
})

test('credential responses can supply a relay and reject unusable data', () => {
  const credentials = { username: 'temporary-user', credential: 'temporary-password' }
  assert.deepEqual(turnCredentials({
    ...credentials, urls: ['stun:relay.example:3478', 'turn:relay.example:443?transport=tcp',
      'turns:relay.example:5349?transport=udp', 'turn:relay.example:3478?transport=udp'],
  }, ''), { ...credentials, server: 'relay.example:3478' })
  assert.deepEqual(turnCredentials({ ...credentials, server: 'ignored.example' }, 'chosen.example:3478'),
    { ...credentials, server: 'chosen.example:3478' })
  assert.equal(turnCredentials({ ...credentials, error: 'No credentials', server: 'relay.example' }, ''), null)
  assert.equal(turnCredentials({ ...credentials, urls: ['turn:relay.example:3478?transport=tcp'] }, ''), null)
  assert.equal(turnCredentials({ ...credentials, username: ' ', server: 'relay.example' }, ''), null)
  assert.deepEqual(turnCredentials({ iceServers: [
    { urls: ['stun:relay.example:3478'] },
    { ...credentials, urls: ['turn:relay.example:3478?transport=udp'] },
  ] }, ''), { ...credentials, server: 'relay.example:3478' })
  assert.deepEqual(turnCredentials({ iceServers: {
    ...credentials, urls: ['turn:relay.example:3478?transport=udp'],
  } }, ''), { ...credentials, server: 'relay.example:3478' })
})

test('both zero and total packet loss are valid final results', () => {
  for (const lost of [0, 100]) {
    assert.deepEqual(turnResult({ status: 'complete', sent: 100, lost }), { status: 'complete', sent: 100, lost })
  }
  assert.deepEqual(turnResult({ status: 'timeout' }), { status: 'timeout' })
  assert.deepEqual(turnResult({ status: 'complete', sent: 0, lost: 0 }), { status: 'relay' })
  assert.deepEqual(turnResult({ status: 'complete', sent: 100, lost: 101 }), { status: 'relay' })
})

test('the example issuer checks its bearer token before requesting temporary credentials', async context => {
  const env = { NETSCOPE_ACCESS_TOKEN: 'fixture-access', TURN_KEY_ID: 'fixture-key-id', TURN_KEY_API_TOKEN: 'fixture-server-secret' }
  const response = context.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.equal(url, 'https://rtc.live.cloudflare.com/v1/turn/keys/fixture-key-id/credentials/generate-ice-servers')
    assert.equal(request.headers.Authorization, 'Bearer fixture-server-secret')
    assert.equal(request.redirect, 'error')
    assert.deepEqual(JSON.parse(request.body), { ttl: 300 })
    return Response.json({
      iceServers: [
        { urls: ['stun:relay.example:3478'] },
        { username: 'temporary-user', credential: 'temporary-password', urls: ['turn:relay.example:3478?transport=udp'] },
      ],
    }, { status: 201 })
  })
  const endpoint = 'https://issuer.example/turn-credentials'
  const denied = await issuer.fetch(new Request(endpoint, { headers: { Authorization: 'Bearer invalid' } }), env)
  assert.equal(denied.status, 401)
  assert.equal(response.mock.callCount(), 0)
  const accepted = await issuer.fetch(new Request(endpoint, { headers: { Authorization: 'Bearer fixture-access' } }), env)
  assert.equal(accepted.status, 200)
  assert.equal(accepted.headers.get('Cache-Control'), 'no-store')
  assert.deepEqual(turnCredentials(await accepted.json(), ''), {
    username: 'temporary-user', credential: 'temporary-password', server: 'relay.example:3478',
  })
})

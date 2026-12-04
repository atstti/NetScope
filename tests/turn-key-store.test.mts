import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { createTurnKeyStore } from '../electron/turn-key-store.mts'

const key = { id: 'fixture-key-id', secret: 'fixture-secret' }
const protection = {
  available: async () => true,
  encrypt: async (plainText: string) => Buffer.from(plainText).map(byte => byte ^ 0xff),
  decrypt: async (bytes: Buffer) => bytes.map(byte => byte ^ 0xff).toString(),
}

test('the TURN key store persists only protected data and exposes public metadata', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'netscope-turn-'))
  t.after(() => rm(directory, { force: true, recursive: true }))
  const file = join(directory, 'turn-key.enc')
  const store = createTurnKeyStore(file, protection)
  const info = { id: key.id, persistent: true }

  assert.equal(await store.status(), null)
  assert.deepEqual(await store.save(key), info)
  assert.deepEqual(await readFile(file), await protection.encrypt(JSON.stringify(key)))

  const reopened = createTurnKeyStore(file, protection)
  assert.deepEqual(await reopened.status(), info)
  assert.deepEqual(await reopened.key(), key)
  await reopened.forget()
  assert.equal(await reopened.status(), null)
  await assert.rejects(readFile(file), { code: 'ENOENT' })
})

test('a session key replaces a previously saved key if protection is unavailable', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'netscope-turn-'))
  t.after(() => rm(directory, { force: true, recursive: true }))
  const file = join(directory, 'turn-key.enc')
  await createTurnKeyStore(file, protection).save(key)

  const replacement = { id: 'new-fixture', secret: 'new-fixture-secret' }
  const store = createTurnKeyStore(file, { ...protection, available: async () => false })
  assert.deepEqual(await store.save(replacement), { id: replacement.id, persistent: false })
  assert.deepEqual(await store.key(), replacement)
  assert.equal(await createTurnKeyStore(file, protection).status(), null)
  await assert.rejects(readFile(file), { code: 'ENOENT' })
})

import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { cloudflareTurnKey } from './turn-config.mts'
import type { CloudflareTurnKey, TurnKeyInfo } from './turn-config.mjs'

type KeyProtection = {
  available(): Promise<boolean>
  encrypt(plainText: string): Promise<Buffer>
  decrypt(encrypted: Buffer): Promise<string>
}

type StoredKey = { key: CloudflareTurnKey; persistent: boolean }

function info(stored: StoredKey | null): TurnKeyInfo | null {
  return stored ? { id: stored.key.id, persistent: stored.persistent } : null
}

export function createTurnKeyStore(file: string, protection: KeyProtection) {
  let state: StoredKey | null | undefined
  let pending = Promise.resolve()

  function serialize<T>(operation: () => Promise<T>): Promise<T> {
    const next = pending.then(operation)
    pending = next.then(() => {}, () => {})
    return next
  }

  async function current() {
    if (state !== undefined) return state
    try {
      const encrypted = await readFile(file)
      if (encrypted.length > 16_384 || !await protection.available()) return null
      const key = cloudflareTurnKey(JSON.parse(await protection.decrypt(encrypted)))
      state = key ? { key, persistent: true } : null
      return state
    } catch {
      return null
    }
  }

  return {
    key: () => serialize(async () => (await current())?.key ?? null),
    status: () => serialize(async () => info(await current())),
    save: (key: CloudflareTurnKey) => serialize(async () => {
      let encrypted: Buffer | null = null
      try {
        if (await protection.available()) {
          encrypted = await protection.encrypt(JSON.stringify(key))
        }
      } catch {
        // The key can still be used for this session if OS encryption is unavailable.
      }

      if (encrypted) {
        const temporary = `${file}.${randomUUID()}.tmp`
        try {
          await writeFile(temporary, encrypted, { flag: 'wx', mode: 0o600 })
          await rename(temporary, file)
        } finally {
          await rm(temporary, { force: true })
        }
      } else {
        // A replacement saved for this session must not restore the old key on restart.
        await rm(file, { force: true })
      }

      state = { key, persistent: encrypted !== null }
      return { id: key.id, persistent: state.persistent }
    }),
    forget: () => serialize(async () => {
      await rm(file, { force: true })
      state = null
    }),
  }
}

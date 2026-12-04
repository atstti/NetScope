import type { CloudflareTurnKey, TurnCredentials, TurnKeyInfo, TurnRequest, TurnResult } from '../electron/turn-config.mjs'

declare global {
  const __NETSCOPE_VERSION__: string

  interface Window {
    netscope?: {
      version(): Promise<string>
      measurePacketLoss(request: TurnRequest): Promise<TurnResult>
      cancelPacketLoss(): Promise<void>
      turnKeyStatus(): Promise<TurnKeyInfo | null>
      saveTurnKey(key: CloudflareTurnKey): Promise<TurnKeyInfo>
      forgetTurnKey(): Promise<void>
    }
    netscopeTurn?: {
      input(): Promise<TurnCredentials | null>
      result(value: TurnResult): void
    }
  }
}

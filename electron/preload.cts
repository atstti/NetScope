import { contextBridge, ipcRenderer } from 'electron'
import type { CloudflareTurnKey, TurnRequest } from './turn-config.mjs'

contextBridge.exposeInMainWorld('netscope', Object.freeze({
  measurePacketLoss: (request: TurnRequest) => ipcRenderer.invoke('netscope:turn-start', request),
  cancelPacketLoss: (): Promise<void> => ipcRenderer.invoke('netscope:turn-cancel'),
  turnKeyStatus: () => ipcRenderer.invoke('netscope:turn-key-status'),
  saveTurnKey: (key: CloudflareTurnKey) => ipcRenderer.invoke('netscope:turn-key-save', key),
  forgetTurnKey: (): Promise<void> => ipcRenderer.invoke('netscope:turn-key-forget'),
  version: (): Promise<string> => ipcRenderer.invoke('netscope:version'),
}))

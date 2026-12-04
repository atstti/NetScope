import { contextBridge, ipcRenderer } from 'electron'
import type { TurnRequest } from './turn-config.mjs'

contextBridge.exposeInMainWorld('netscope', Object.freeze({
  measurePacketLoss: (request: TurnRequest) => ipcRenderer.invoke('netscope:turn-start', request),
  cancelPacketLoss: (): Promise<void> => ipcRenderer.invoke('netscope:turn-cancel'),
  version: (): Promise<string> => ipcRenderer.invoke('netscope:version'),
}))

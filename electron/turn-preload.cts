import { contextBridge, ipcRenderer } from 'electron'
import type { TurnResult } from './turn-config.mjs'

contextBridge.exposeInMainWorld('netscopeTurn', Object.freeze({
  input: () => ipcRenderer.invoke('netscope:turn-input'),
  result: (value: TurnResult) => ipcRenderer.send('netscope:turn-result', value),
}))

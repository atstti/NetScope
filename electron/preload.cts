import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('netscope', Object.freeze({
  version: (): Promise<string> => ipcRenderer.invoke('netscope:version'),
}))

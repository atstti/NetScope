import { BrowserWindow, ipcMain, net } from 'electron'
import type { IpcMainInvokeEvent } from 'electron'
import path from 'node:path'
import { turnCredentials, turnRequest, turnResult } from './turn-config.mjs'
import type { TurnCredentials, TurnResult } from './turn-config.mjs'

const entry = 'app://netscope/turn.html'
const CREDENTIAL_TIMEOUT_MS = 5_000
const RELAY_TIMEOUT_MS = 16_000
const MAX_CREDENTIAL_BYTES = 16_384

async function readCredentials(response: Response) {
  if (!response.ok || !response.body) return null
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let size = 0
  let body = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) return JSON.parse(body + decoder.decode()) as unknown
      size += value.byteLength
      if (size > MAX_CREDENTIAL_BYTES) {
        await reader.cancel()
        return null
      }
      body += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
}

type Run = {
  window: BrowserWindow | null
  credentials: TurnCredentials | null
  abort: AbortController
  timeout?: ReturnType<typeof setTimeout>
  finish: (value: TurnResult) => void
}

export function registerTurn(
  isAppFrame: (event: IpcMainInvokeEvent) => boolean,
  lockDown: (window: BrowserWindow) => void,
) {
  let active: Run | null = null

  function isTurnFrame(event: IpcMainInvokeEvent, run: Run) {
    return run.window?.webContents === event.sender &&
      event.senderFrame === event.sender.mainFrame && event.senderFrame?.url === entry
  }

  ipcMain.handle('netscope:turn-start', (event, input: unknown): Promise<TurnResult> => {
    if (!isAppFrame(event)) throw new Error('Untrusted IPC sender')
    const request = turnRequest(input)
    if (!request || active) return Promise.resolve({ status: 'credentials' })

    return new Promise(resolve => {
      const owner = event.sender
      const cancelOnClose = () => run.finish({ status: 'cancelled' })
      const run: Run = {
        window: null,
        credentials: null,
        abort: new AbortController(),
        finish(result) {
          if (active !== run) return
          active = null
          if (!owner.isDestroyed()) owner.removeListener('destroyed', cancelOnClose)
          run.credentials = null
          clearTimeout(run.timeout)
          run.abort.abort()
          if (run.window && !run.window.isDestroyed()) run.window.destroy()
          resolve(result)
        },
      }
      active = run
      owner.once('destroyed', cancelOnClose)

      run.timeout = setTimeout(() => run.finish({ status: 'credentials' }), CREDENTIAL_TIMEOUT_MS)
      const headers = new Headers({ Accept: 'application/json' })
      if (request.accessToken) headers.set('Authorization', `Bearer ${request.accessToken}`)
      void net.fetch(request.endpoint, {
        headers, credentials: 'omit', redirect: 'error', cache: 'no-store',
        signal: run.abort.signal,
      }).then(readCredentials).then(data => {
        if (active !== run) return
        run.credentials = turnCredentials(data, request.relay)
        if (!run.credentials) return run.finish({ status: 'credentials' })
        clearTimeout(run.timeout)
        run.timeout = setTimeout(() => run.finish({ status: 'timeout' }), RELAY_TIMEOUT_MS)
        try {
          const window = new BrowserWindow({
            show: false,
            webPreferences: {
              preload: path.join(__dirname, 'turn-preload.cjs'),
              contextIsolation: true, nodeIntegration: false, sandbox: true,
              webSecurity: true, backgroundThrottling: false,
            },
          })
          run.window = window
          lockDown(window)
          window.webContents.once('render-process-gone', () => run.finish({ status: 'relay' }))
          void window.loadURL(entry).catch(() => run.finish({ status: 'relay' }))
        } catch {
          run.finish({ status: 'relay' })
        }
      }).catch(() => run.finish({ status: 'credentials' }))
    })
  })

  ipcMain.handle('netscope:turn-cancel', event => {
    if (!isAppFrame(event)) throw new Error('Untrusted IPC sender')
    active?.finish({ status: 'cancelled' })
  })

  ipcMain.handle('netscope:turn-input', event => {
    const run = active
    if (!run || !isTurnFrame(event, run)) throw new Error('Untrusted IPC sender')
    const credentials = run.credentials
    run.credentials = null
    return credentials
  })

  ipcMain.on('netscope:turn-result', (event, result: unknown) => {
    const run = active
    if (!run || !isTurnFrame(event, run)) return
    run.finish(turnResult(result))
  })
}

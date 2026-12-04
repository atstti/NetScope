import { app, BrowserWindow, ipcMain, net, protocol, session } from 'electron'
import type { IpcMainInvokeEvent } from 'electron'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { registerTurn } from './turn-runner.cjs'

const origin = 'app://netscope'
const entry = `${origin}/index.html`
const rendererDirectory = path.resolve(__dirname, '../dist')

protocol.registerSchemesAsPrivileged([{
  scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true },
}])

let window: BrowserWindow | null = null
const hasLock = app.requestSingleInstanceLock()
if (!hasLock) app.quit()

function isAppFrame(event: IpcMainInvokeEvent) {
  return window?.webContents === event.sender &&
    event.senderFrame === event.sender.mainFrame && event.senderFrame?.url === entry
}

function lockDown(target: BrowserWindow) {
  const web = target.webContents
  web.setWindowOpenHandler(() => ({ action: 'deny' }))
  web.on('will-navigate', event => event.preventDefault())
  web.on('will-frame-navigate', event => event.preventDefault())
  web.on('will-attach-webview', event => event.preventDefault())
}

function createWindow() {
  window = new BrowserWindow({
    title: 'NetScope', width: 1440, height: 960, minWidth: 860, minHeight: 720,
    show: false, backgroundColor: '#0b1018',
    icon: path.join(rendererDirectory, 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      webSecurity: true, spellcheck: false,
    },
  })
  lockDown(window)
  window.once('ready-to-show', () => window?.show())
  window.on('closed', () => { window = null })
  void window.loadURL(entry)
}

if (hasLock) {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })

  void app.whenReady().then(() => {
    session.defaultSession.setPermissionCheckHandler(() => false)
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, reply) => reply(false))
    protocol.handle('app', request => {
      const url = new URL(request.url)
      if (url.host !== 'netscope' || request.method !== 'GET') {
        return new Response(null, { status: 403 })
      }
      const pathname = url.pathname === '/' ? '/index.html' : url.pathname
      if (!/^\/(?:assets\/[\w.-]+|index\.html|turn\.html|icon\.png)$/.test(pathname)) {
        return new Response(null, { status: 404 })
      }
      const target = path.join(rendererDirectory, pathname)
      return net.fetch(pathToFileURL(target).href)
    })

    ipcMain.handle('netscope:version', event => {
      if (!isAppFrame(event)) throw new Error('Untrusted IPC sender')
      return app.getVersion()
    })
    registerTurn(isAppFrame, lockDown)
    createWindow()
    app.on('activate', () => { if (!window) createWindow() })
  })

  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
}

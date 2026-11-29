// Windows wrapper: one window showing the same single-file app that opens in a browser.
// The page gets no Node access; it runs exactly as it does in Chrome.
const { app, BrowserWindow, Menu, shell } = require('electron')
const path = require('node:path')

const external = url => /^(https?:|mailto:|tel:)/i.test(url)

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 560, backgroundColor: '#f4efe4', title: 'أراضي', autoHideMenuBar: true,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  })
  // Web links (GeoPST, email) open in the user's own browser; stored files (blob:) open in a viewer window of ours.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (external(url)) { shell.openExternal(url); return { action: 'deny' } }
    return url.startsWith('blob:') ? { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, title: 'أراضي — ملف' } } : { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => { if (external(url)) { event.preventDefault(); shell.openExternal(url) } })
  win.loadFile(path.join(__dirname, 'app', 'index.html'))
}

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', () => { const [w] = BrowserWindow.getAllWindows(); if (w) { if (w.isMinimized()) w.restore(); w.focus() } })
  app.whenReady().then(() => { Menu.setApplicationMenu(null); createWindow() })
  app.on('window-all-closed', () => app.quit())
}

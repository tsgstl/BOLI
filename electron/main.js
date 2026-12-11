const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

let mainWindow = null;
let sidecar = null;

const isDev = !app.isPackaged;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 860,
    minWidth: 900,
    minHeight: 640,
    backgroundColor: '#0f1115',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/** 启动本地 sidecar（Fastify API，端口 3000） */
function startSidecar() {
  const entry = isDev
    ? path.join(__dirname, '../sidecar/index.js')
    : path.join(process.resourcesPath, 'sidecar/index.js');

  sidecar = spawn(process.execPath, [entry], {
    windowsHide: true,
    env: { ...process.env, PORT: '3000' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  sidecar.stdout.on('data', (d) => console.log('[sidecar]', d.toString().trim()));
  sidecar.stderr.on('data', (d) => console.error('[sidecar:err]', d.toString().trim()));
  sidecar.on('exit', (code) => console.log('[sidecar] exited', code));
}

function stopSidecar() {
  if (sidecar && !sidecar.killed) {
    sidecar.kill();
    sidecar = null;
  }
}

app.whenReady().then(() => {
  startSidecar();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  stopSidecar();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', stopSidecar);

ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('app:openPath', (_e, p) => shell.openPath(p));
ipcMain.handle('app:showItem', (_e, p) => shell.showItemInFolder(p));

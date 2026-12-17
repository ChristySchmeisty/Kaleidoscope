// Kaleidoscope – desktop shell (Electron).
//
// Folder layout of a release (everything portable, nothing installed):
//   Kaleidoscope.exe
//   app/index.html + app/module/*.js   <- the visualizer itself (updated automatically from GitHub releases)
//   data/                              <- settings, Spotify login, GIFs, taste notes (created on first start)
//
// Start options:  --windowed  (normal window)   --no-autostart  (don't grab system audio on start)
//                 --no-update (skip the update check)   --appdata (keep data in %APPDATA% instead of data/)
// Development:    npm start  (loads ../app/index.html, data stays in the normal Electron profile)
const { app, BrowserWindow, session, desktopCapturer, Menu, ipcMain, powerSaveBlocker, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const updater = require('./updater');

const WINDOWED = process.argv.includes('--windowed');
const AUTOSTART = !process.argv.includes('--no-autostart');
const NO_UPDATE = process.argv.includes('--no-update');

app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');

const EXE_DIR = process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(process.execPath);
const APP_DIR = app.isPackaged ? path.join(EXE_DIR, 'app') : path.join(__dirname, '..', 'app');

// ---------- portable data folder (must happen before app.ready) ----------
const SKIP_COPY = /(^|[\\/])(Cache|Code Cache|GPUCache|DawnCache|DawnGraphiteCache|DawnWebGPUCache|ShaderCache|GrShaderCache|Crashpad|blob_storage)([\\/]|$)/;
let DATA_DIR = null;
if (app.isPackaged && !process.argv.includes('--appdata')) {
  const dataDir = path.join(EXE_DIR, 'data');
  try {
    if (!fs.existsSync(dataDir)) {
      const legacy = path.join(EXE_DIR, 'daten');                       // v25 portable folder
      if (fs.existsSync(legacy)) fs.renameSync(legacy, dataDir);
      else {
        fs.mkdirSync(dataDir, { recursive: true });
        // first start: take over settings/GIFs of an older installed version on this PC
        const appData = app.getPath('appData');
        for (const name of ['Kaleidoscope', 'Kaleidoskop', 'kaleidoskop']) {
          const old = path.join(appData, name);
          if (fs.existsSync(old) && path.resolve(old) !== path.resolve(dataDir)) {
            try { fs.cpSync(old, dataDir, { recursive: true, filter: (src) => !SKIP_COPY.test(path.relative(old, src)) }); } catch (e) {}
            break;
          }
        }
      }
    }
    fs.accessSync(dataDir, fs.constants.W_OK);
    DATA_DIR = dataDir;
  } catch (e) { DATA_DIR = null; }                                   // read-only location -> normal AppData profile
  if (DATA_DIR) { app.setPath('userData', DATA_DIR); app.setPath('sessionData', DATA_DIR); }
}

if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
let updateNote = null;                                               // message shown in the app after an update

function resolveHtml() {
  const cands = [path.join(APP_DIR, 'index.html')];
  if (app.isPackaged) cands.push(path.join(EXE_DIR, 'kaleidoskop.html'));   // very old layout
  for (const c of cands) { try { if (fs.existsSync(c)) return c; } catch (e) {} }
  return cands[0];
}

function updaterOptions() {
  return { appDir: APP_DIR, dataDir: DATA_DIR || app.getPath('userData'), shellVersion: app.getVersion(), packaged: app.isPackaged };
}

function createWindow() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1280, height: 720,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false,
    },
  });

  powerSaveBlocker.start('prevent-display-sleep');                     // keep the TV awake

  // grab system audio directly ('loopback' = everything the speakers play), no picker dialog
  session.defaultSession.setDisplayMediaRequestHandler(async (request, callback) => {
    try {
      const sources = await desktopCapturer.getSources({ types: ['screen'] });
      callback({ video: sources[0], audio: 'loopback' });
    } catch (e) { console.error('Capture failed:', e); callback({}); }
  });
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => cb(true));

  // calibration recordings go straight to Documents\Kaleidoscope recordings
  session.defaultSession.on('will-download', (e, item) => {
    const dir = path.join(app.getPath('documents'), 'Kaleidoscope recordings');
    fs.mkdirSync(dir, { recursive: true });
    item.setSavePath(path.join(dir, item.getFilename()));
  });

  const htmlFile = resolveHtml();
  console.log('Loading', htmlFile);
  win.loadFile(htmlFile);
  win.once('ready-to-show', () => win.show());

  win.webContents.on('did-finish-load', async () => {
    if (AUTOSTART) await win.webContents.executeJavaScript(`document.getElementById('startBtn').click()`, true).catch(() => {});
    if (!WINDOWED) await win.webContents.executeJavaScript(`document.documentElement.requestFullscreen()`, true).catch(() => {});
    if (updateNote) {
      const msg = JSON.stringify(updateNote); updateNote = null;
      setTimeout(() => win && win.webContents.executeJavaScript(`typeof notify === 'function' && notify(${msg}, 6000)`).catch(() => {}), 2500);
    }
  });
}

// Spotify login in its own window. The redirect to http://127.0.0.1:8888/callback is intercepted, no server needed.
ipcMain.handle('spotify-auth', (e, { url, redirectUri }) => new Promise((resolve, reject) => {
  const parent = BrowserWindow.fromWebContents(e.sender);
  if (parent && parent.isFullScreen()) parent.setFullScreen(false);
  const ses = session.fromPartition('persist:spotify-auth');
  const auth = new BrowserWindow({ width: 520, height: 780, parent, autoHideMenuBar: true, title: 'Connect Spotify', webPreferences: { session: ses } });
  let done = false;
  const finish = (target) => { if (done) return; done = true; resolve(target); setImmediate(() => { if (!auth.isDestroyed()) auth.close(); }); };
  ses.webRequest.onBeforeRequest({ urls: [redirectUri + '*'] }, (details, cb) => { cb({ cancel: true }); finish(details.url); });
  const check = (ev, target) => { if (target && target.startsWith(redirectUri)) { ev.preventDefault(); finish(target); } };
  auth.webContents.on('will-redirect', check);
  auth.webContents.on('will-navigate', check);
  auth.on('closed', () => { if (!done) reject(new Error('Login cancelled')); });
  auth.loadURL(url);
}));

// reconnect audio (e.g. after switching the output device) – with a simulated user gesture
ipcMain.on('request-reconnect', (e) => {
  e.sender.executeJavaScript('window.kaleidoReconnect && window.kaleidoReconnect()', true).catch(() => {});
});

// ---------- updates (settings panel: "Check now", auto on/off) ----------
ipcMain.handle('update-info', () => updater.info(updaterOptions()));
ipcMain.handle('update-set-auto', (e, on) => updater.setAuto(updaterOptions(), !!on));
ipcMain.handle('update-check', async (e) => {
  const r = await updater.checkAndApply(updaterOptions(), { timeoutMs: 20000 });
  if (r.status === 'updated') { updateNote = r.message; setTimeout(() => win && win.reload(), 600); }
  return r;
});
ipcMain.handle('open-url', (e, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });

app.whenReady().then(async () => {
  // quick update check before the window opens (gives up after a few seconds when offline)
  if (!NO_UPDATE && app.isPackaged) {
    try {
      const r = await updater.checkAndApply(updaterOptions(), { timeoutMs: 4000, auto: true });
      if (r.status === 'updated' || r.status === 'shell-outdated') updateNote = r.message;
    } catch (e) { console.warn('Update check failed:', e.message); }
  }
  createWindow();
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());

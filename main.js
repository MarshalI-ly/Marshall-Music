const { app, BrowserWindow, ipcMain, screen, globalShortcut, Tray, Menu, nativeImage, session } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const { YouTube } = require('youtube-sr');
const gauth = require('./youtube-auth');

app.setAppUserModelId('com.marshall.music');
// keep the widget and the player alive/animating when other apps are in front
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const ICON = path.join(__dirname, 'assets', 'icon.png');
const PARTITION = 'persist:marshall';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const startHidden = process.argv.includes('--hidden');

// ---------- settings ----------
const DEFAULTS = {
  theme: 'silk',
  accent: '#a78bfa',
  accent2: '#f472b6',
  blur: 24,
  spinCd: true,
  showVideo: false,
  widget: true,
  widgetMode: 'taskbar', // 'taskbar' = on the taskbar's left corner, 'above' = just above it
  widgetBars: true,
  volume: 80,
  background: true, // keep running in the tray when the window is closed
  startup: false, // start with Windows
};
let settings = { ...DEFAULTS };
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function loadSettings() {
  try { settings = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(settingsFile(), 'utf8')) }; } catch {}
}
function saveSettings() {
  try { fs.writeFileSync(settingsFile(), JSON.stringify(settings)); } catch {}
}

// ---------- tiny local server (YouTube embeds need a real http origin) ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };
function startServer() {
  return new Promise((resolve) => {
    const root = path.join(__dirname, 'renderer');
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.normalize(path.join(root, p));
      if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
      fs.readFile(file, (err, data) => {
        if (err) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
        res.end(data);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv.address().port));
  });
}

// ---------- YouTube search ----------
const YT_RE = /(?:youtu\.be\/|v=|\/shorts\/|\/embed\/)([\w-]{11})/;
const mapVideo = (v) => ({
  id: v.id,
  title: v.title || 'Untitled',
  artist: (v.channel && v.channel.name) || '',
  duration: v.durationFormatted || '',
  thumb: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
});
async function search(q) {
  q = String(q || '').trim();
  if (!q) return [];
  try {
    const m = q.match(YT_RE);
    if (m) {
      const v = await YouTube.getVideo('https://www.youtube.com/watch?v=' + m[1]);
      return [mapVideo(v)];
    }
    const r = await YouTube.search(q, { limit: 24, type: 'video' });
    return r.filter((v) => v.id && v.duration > 0).map(mapVideo);
  } catch (e) {
    return { error: String((e && e.message) || e) };
  }
}

// ---------- YouTube account (Google device-code sign-in + YouTube API feeds, see youtube-auth.js) ----------
const ytSession = () => session.fromPartition(PARTITION);

// ---------- windows ----------
let main = null, widget = null, tray = null, port = 0, lastState = null, keepOnTop = null, quitting = false;

function showMain() {
  if (!main) return;
  if (main.isMinimized()) main.restore();
  main.show();
  main.focus();
}

function createMain() {
  main = new BrowserWindow({
    width: 1180, height: 760, minWidth: 900, minHeight: 600,
    backgroundColor: '#0b0b14',
    title: 'Marshall Music',
    icon: ICON,
    show: false,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#ffffff', height: 40 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      autoplayPolicy: 'no-user-gesture-required',
      partition: PARTITION,
      backgroundThrottling: false,
    },
  });
  main.setMenuBarVisibility(false);
  main.loadURL(`http://127.0.0.1:${port}/index.html`);
  main.once('ready-to-show', () => { if (!startHidden) main.show(); });
  main.on('close', (e) => {
    if (!quitting && settings.background) { e.preventDefault(); main.hide(); }
  });
  main.on('closed', () => { main = null; app.quit(); });
}

function createTray() {
  const img = nativeImage.createFromPath(ICON).resize({ width: 20, height: 20 });
  tray = new Tray(img);
  tray.setToolTip('Marshall Music');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open Marshall Music', click: showMain },
    { type: 'separator' },
    { label: 'Play / Pause', click: () => ipcMain.emit('cmd', null, 'toggle') },
    { label: 'Next', click: () => ipcMain.emit('cmd', null, 'next') },
    { label: 'Previous', click: () => ipcMain.emit('cmd', null, 'prev') },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]));
  tray.on('click', showMain);
}

function placeWidget() {
  if (!widget) return;
  const d = screen.getPrimaryDisplay();
  const b = d.bounds, w = d.workArea;
  const H = 48, W = 300;
  const onBar = settings.widgetMode === 'taskbar';
  const y = onBar ? b.y + b.height - H : w.y + w.height - H - 8;
  const x = b.x + (onBar ? 6 : 12);
  widget.setBounds({ x, y, width: W, height: H });
}

function createWidget() {
  widget = new BrowserWindow({
    width: 300, height: 48, frame: false, transparent: true, resizable: false, skipTaskbar: true,
    alwaysOnTop: true, focusable: false, hasShadow: false, show: false, thickFrame: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, backgroundThrottling: false },
  });
  widget.setAlwaysOnTop(true, 'screen-saver');
  widget.loadURL(`http://127.0.0.1:${port}/widget.html`);
  widget.once('ready-to-show', () => { placeWidget(); widget.showInactive(); });
  widget.on('closed', () => { widget = null; });
  keepOnTop = setInterval(() => {
    if (widget && !widget.isDestroyed() && widget.isVisible()) {
      widget.setAlwaysOnTop(true, 'screen-saver');
      widget.moveTop();
    }
  }, 1000);
}

function destroyWidget() {
  if (keepOnTop) { clearInterval(keepOnTop); keepOnTop = null; }
  if (widget) { widget.destroy(); widget = null; }
}

function applyWidget() {
  if (settings.widget && !widget) createWidget();
  else if (!settings.widget && widget) destroyWidget();
  else placeWidget();
}

function broadcast(channel, payload) {
  for (const w of [main, widget]) if (w && !w.isDestroyed()) w.webContents.send(channel, payload);
}

// ---------- auto update (GitHub Releases) ----------
const { autoUpdater } = require('electron-updater');
let updateInfo = { status: 'idle', version: app.getVersion() };
function setUpdate(patch) {
  updateInfo = { ...updateInfo, ...patch };
  broadcast('update', updateInfo);
}
function checkUpdates() {
  if (!app.isPackaged) return setUpdate({ status: 'dev' });
  autoUpdater.checkForUpdates().catch(() => {});
}
function initUpdater() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => setUpdate({ status: 'checking' }));
  autoUpdater.on('update-available', (i) => setUpdate({ status: 'downloading', next: i.version, percent: 0 }));
  autoUpdater.on('update-not-available', () => setUpdate({ status: 'uptodate' }));
  autoUpdater.on('download-progress', (p) => setUpdate({ status: 'downloading', percent: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (i) => setUpdate({ status: 'ready', next: i.version }));
  autoUpdater.on('error', (e) => setUpdate({ status: 'error', error: String((e && e.message) || e).slice(0, 160) }));
  setTimeout(checkUpdates, 5000);
  setInterval(checkUpdates, 3 * 60 * 60 * 1000);
}

// ---------- IPC ----------
ipcMain.handle('update:get', () => updateInfo);
ipcMain.on('update:check', () => checkUpdates());
ipcMain.on('update:install', () => { quitting = true; autoUpdater.quitAndInstall(true, true); });
ipcMain.handle('yt:search', (_e, q) => search(q));
ipcMain.handle('yt:feed', (_e, kind) => gauth.getFeed(kind));
ipcMain.handle('auth:get', async () => ({ signedIn: gauth.isSignedIn() }));
ipcMain.on('auth:login', () => {
  gauth.startLogin(async (ev) => {
    if (ev.state === 'done') broadcast('auth', { signedIn: true });
    broadcast('authflow', ev);
  });
});
ipcMain.on('auth:cancel', () => gauth.cancelLogin());
ipcMain.on('auth:open', (_e, url) => gauth.openVerify(url));
ipcMain.on('auth:logout', () => { gauth.logout(); broadcast('auth', { signedIn: false }); });
ipcMain.handle('settings:get', () => settings);
ipcMain.on('settings:set', (_e, k, v) => {
  if (!(k in DEFAULTS)) return;
  settings[k] = v;
  saveSettings();
  broadcast('settings', settings);
  if (k === 'widget' || k === 'widgetMode') applyWidget();
  if (k === 'startup' && app.isPackaged) app.setLoginItemSettings({ openAtLogin: !!v, args: ['--hidden'] });
});
ipcMain.handle('state:get', () => lastState);
ipcMain.on('player:state', (_e, s) => {
  lastState = s;
  if (widget && !widget.isDestroyed()) widget.webContents.send('state', s);
  if (main && !main.isDestroyed()) main.setProgressBar(s.playing && s.duration ? Math.min(1, s.time / s.duration) : -1);
});
ipcMain.on('cmd', (_e, c) => {
  if (c === 'show') { showMain(); return; }
  if (main && !main.isDestroyed()) main.webContents.send('cmd', c);
});

// ---------- lifecycle ----------
const lock = app.requestSingleInstanceLock();
if (!lock) app.quit();
else {
  app.on('second-instance', () => showMain());
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(async () => {
    loadSettings();
    gauth.loadToken();
    ytSession().setUserAgent(UA);
    port = await startServer();
    createMain();
    createTray();
    if (settings.widget) createWidget();
    initUpdater();
    screen.on('display-metrics-changed', placeWidget);
    screen.on('display-added', placeWidget);
    screen.on('display-removed', placeWidget);
    const keys = { MediaPlayPause: 'toggle', MediaNextTrack: 'next', MediaPreviousTrack: 'prev' };
    for (const [k, c] of Object.entries(keys)) { try { globalShortcut.register(k, () => ipcMain.emit('cmd', null, c)); } catch {} }
  });
  app.on('will-quit', () => globalShortcut.unregisterAll());
  app.on('window-all-closed', () => app.quit());
}

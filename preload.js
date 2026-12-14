const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  search: (q) => ipcRenderer.invoke('yt:search', q),
  feed: (kind) => ipcRenderer.invoke('yt:feed', kind),
  getAuth: () => ipcRenderer.invoke('auth:get'),
  onAuth: (cb) => ipcRenderer.on('auth', (_e, a) => cb(a)),
  login: () => ipcRenderer.send('auth:login'),
  logout: () => ipcRenderer.send('auth:logout'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSetting: (k, v) => ipcRenderer.send('settings:set', k, v),
  onSettings: (cb) => ipcRenderer.on('settings', (_e, s) => cb(s)),
  sendState: (s) => ipcRenderer.send('player:state', s),
  getState: () => ipcRenderer.invoke('state:get'),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  cmd: (c) => ipcRenderer.send('cmd', c),
  onCmd: (cb) => ipcRenderer.on('cmd', (_e, c) => cb(c)),
  getUpdate: () => ipcRenderer.invoke('update:get'),
  onUpdate: (cb) => ipcRenderer.on('update', (_e, u) => cb(u)),
  checkUpdate: () => ipcRenderer.send('update:check'),
  installUpdate: () => ipcRenderer.send('update:install'),
});

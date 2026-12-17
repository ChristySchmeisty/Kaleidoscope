// Narrow bridge between the page and the desktop app
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kaleido', {
  isElectron: true,
  spotifyAuth: (url, redirectUri) => ipcRenderer.invoke('spotify-auth', { url, redirectUri }),
  requestReconnect: () => ipcRenderer.send('request-reconnect'),
  update: {
    info: () => ipcRenderer.invoke('update-info'),
    check: () => ipcRenderer.invoke('update-check'),
    setAuto: (on) => ipcRenderer.invoke('update-set-auto', on),
  },
  openUrl: (url) => ipcRenderer.invoke('open-url', url),
});

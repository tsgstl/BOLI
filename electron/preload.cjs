const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('boli', {
  version: () => ipcRenderer.invoke('app:version'),
  openPath: (p) => ipcRenderer.invoke('app:openPath', p),
  showItem: (p) => ipcRenderer.invoke('app:showItem', p)
});

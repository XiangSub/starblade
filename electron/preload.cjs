const { contextBridge, ipcRenderer } = require("electron");

// The first state can arrive before the game has loaded far enough to listen.
let updateState = null;
const updateListeners = new Set();
ipcRenderer.on("starblade:update", (_event, state) => {
  updateState = state;
  for (const listener of updateListeners) listener(state);
});

contextBridge.exposeInMainWorld("starbladeDesktop", {
  isDesktop: true,
  platform: process.platform,
  toggleFullscreen: () => ipcRenderer.invoke("starblade:toggle-fullscreen"),
  setTitle: title => ipcRenderer.invoke("starblade:set-title", title),
  captureScreenshot: () => ipcRenderer.invoke("starblade:screenshot"),
  openScreenshots: () => ipcRenderer.invoke("starblade:open-screenshots"),
  exportSave: json => ipcRenderer.invoke("starblade:export-save", json),
  importSave: () => ipcRenderer.invoke("starblade:import-save"),
  appendErrorLog: text => ipcRenderer.invoke("starblade:append-error-log", text),
  onUpdate: listener => {
    updateListeners.add(listener);
    if (updateState) listener(updateState);
  },
  applyUpdate: () => ipcRenderer.invoke("starblade:apply-update"),
  quit: () => ipcRenderer.invoke("starblade:quit"),
});

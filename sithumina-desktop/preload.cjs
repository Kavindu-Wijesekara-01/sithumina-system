const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("setup", {
  chooseKey: () => ipcRenderer.invoke("setup:choose-key"),
  quit: () => ipcRenderer.invoke("setup:quit"),
});

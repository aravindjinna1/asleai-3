const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("qrRestoreFloater", {
  restoreWindow: () => ipcRenderer.invoke("ai-bridge:restore-from-floater"),
  startDrag: () => ipcRenderer.send("ai-bridge:floater-drag-start"),
  moveDrag: (dx, dy) => ipcRenderer.send("ai-bridge:floater-drag-move", { dx, dy }),
  endDrag: () => ipcRenderer.send("ai-bridge:floater-drag-end"),
  setMousePassthrough: (ignore) =>
    ipcRenderer.send("ai-bridge:floater-mouse-passthrough", Boolean(ignore))
});

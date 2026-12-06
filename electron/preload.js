const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("aiBridgeDesktop", {
  isElectron: true,
  readScreen: () => ipcRenderer.invoke("ai-bridge:read-screen"),
  captureScreenImage: () => ipcRenderer.invoke("ai-bridge:capture-screen-image"),
  getListenCapabilities: () => ipcRenderer.invoke("ai-bridge:get-listen-capabilities"),
  getAppInfo: () => ipcRenderer.invoke("ai-bridge:get-app-info"),
  retryRemoteLoad: () => ipcRenderer.invoke("ai-bridge:retry-remote-load"),
  setActivityState: (state) => ipcRenderer.invoke("ai-bridge:set-activity-state", state),
  setOpacity: (val) => ipcRenderer.invoke("ai-bridge:set-opacity", val),
  setWorkspaceActive: (active, opacity) =>
    ipcRenderer.invoke("ai-bridge:set-workspace-active", active, opacity),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke("ai-bridge:set-always-on-top", flag),
  setContentProtection: (flag) => ipcRenderer.invoke("ai-bridge:set-content-protection", flag),
  setCompactMode: (flag) => ipcRenderer.invoke("ai-bridge:set-compact-mode", flag),
  toggleWindow: () => ipcRenderer.invoke("ai-bridge:toggle-window"),
  closeWindow: () => ipcRenderer.invoke("ai-bridge:close-window"),
  getWindowVisibility: () => ipcRenderer.invoke("ai-bridge:get-window-visibility"),
  onWindowVisibilityChange: (callback) => {
    if (typeof callback !== "function") return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("ai-bridge:visibility-changed", handler);
    return () => ipcRenderer.removeListener("ai-bridge:visibility-changed", handler);
  },
  onShortcut: (callback) => {
    if (typeof callback !== "function") return () => {};
    const handler = (_event, action, value) => callback(action, value);
    ipcRenderer.on("ai-bridge:shortcut", handler);
    return () => ipcRenderer.removeListener("ai-bridge:shortcut", handler);
  },
  onUpdateStatus: (callback) => {
    if (typeof callback !== "function") return () => {};
    const handler = (_event, status) => callback(status);
    ipcRenderer.on("ai-bridge:update-status", handler);
    return () => ipcRenderer.removeListener("ai-bridge:update-status", handler);
  },
  onFrontendUpdate: (callback) => {
    if (typeof callback !== "function") return () => {};
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("ai-bridge:frontend-update", handler);
    return () => ipcRenderer.removeListener("ai-bridge:frontend-update", handler);
  }
});

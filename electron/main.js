const electron = require("electron");

// If run via standard Node or with ELECTRON_RUN_AS_NODE=1 (e.g. from IDE terminal),
// re-launch with real Electron without ELECTRON_RUN_AS_NODE
if (typeof electron === "string") {
  const { spawn } = require("child_process");
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(electron, [__filename, ...process.argv.slice(2)], {
    stdio: "inherit",
    env
  });
  child.on("close", (code) => process.exit(code || 0));
  return;
}

const { app, BrowserWindow, Menu, ipcMain, desktopCapturer, screen, session, globalShortcut } = electron;
const http = require("http");
const { spawn } = require("child_process");
const path = require("path");
const fs = require("fs");
const ROOT_DIR = path.resolve(__dirname, "..");
require("dotenv").config({ path: path.join(ROOT_DIR, ".env") });
const { extractTextFromImageBuffer, terminateOcrWorker } = require("./ocr-service");
const {
  DEFAULT_WORKSPACE_OPACITY,
  isWorkspaceRoute,
  clampWorkspaceOpacity,
  stepWorkspaceOpacity,
  getEffectiveWindowOpacity
} = require("./electron-opacity-policy");
const {
  GLOBAL_SHORTCUT_BINDINGS,
  SQUARE_WORKSPACE_WINDOW_SIZE,
  resolveBeforeInputShortcut,
  shouldSkipShortcutDispatch,
  getInitialRevealPlan,
  getStealthTogglePlan,
  clampWindowBoundsToWorkArea,
  buildInitialStealthWindowBounds,
  computeSquareWorkspaceBounds,
  computeMovedBounds,
  buildStealthBrowserWindowOptions,
  parseNativeWindowHandle,
  buildWin32ToolWindowScript
} = require("./electron-shortcuts");

const configuredPort = Number(process.env.APP_PORT || (process.env.PORT !== "8080" ? process.env.PORT : 3000));
const serverPort = Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : 3000;
// Keep Electron on the same origin used by browser development. Local storage
// and auth cookies are origin-scoped, so localhost and 127.0.0.1 are separate sessions.
const serverUrl = `http://localhost:${serverPort}`;
const serverHealthUrl = `http://127.0.0.1:${serverPort}/api/health`;

let serverProcess = null;
let mainWin = null;
let captureInProgress = false;
let stealthHidden = false;
let userAlwaysOnTop = true;
let userContentProtection = true;
let workspaceOpacity = DEFAULT_WORKSPACE_OPACITY;
let workspaceUiActive = false;
let isSquareWorkspaceMode = false;
let normalBounds = { width: 900, height: 550 };
let lastShortcutDispatch = { action: "", at: 0 };
let win32ToolWindowPromise = null;
let queuedWin32ToolWindowOptions = null;

function hideAppFromMacDock() {
  if (process.platform !== "darwin") return;
  try {
    if (typeof app.setActivationPolicy === "function") {
      app.setActivationPolicy("accessory");
    }
  } catch {}
  try {
    app.dock?.hide?.();
  } catch {}
}

function getActiveDisplayWorkArea(win = null) {
  try {
    if (win && !win.isDestroyed()) {
      const display = screen.getDisplayMatching(win.getBounds()) || screen.getPrimaryDisplay();
      if (display?.workArea) return display.workArea;
    }
    const cursorPoint = screen.getCursorScreenPoint();
    const cursorDisplay = screen.getDisplayNearestPoint(cursorPoint) || screen.getPrimaryDisplay();
    if (cursorDisplay?.workArea) return cursorDisplay.workArea;
  } catch {}
  return { x: 0, y: 0, width: 1280, height: 800 };
}

function enforceWin32ToolWindowStyle(win, options = {}) {
  if (process.platform !== "win32" || !win || win.isDestroyed()) {
    return Promise.resolve(false);
  }
  const normalized = {
    alwaysOnTop: options.alwaysOnTop !== undefined ? Boolean(options.alwaysOnTop) : userAlwaysOnTop,
    ensureVisible: Boolean(options.ensureVisible)
  };
  if (win32ToolWindowPromise) {
    queuedWin32ToolWindowOptions = {
      alwaysOnTop: normalized.alwaysOnTop,
      ensureVisible: Boolean(queuedWin32ToolWindowOptions?.ensureVisible || normalized.ensureVisible)
    };
    return win32ToolWindowPromise;
  }
  win32ToolWindowPromise = new Promise((resolve) => {
    try {
      const hwnd = parseNativeWindowHandle(win.getNativeWindowHandle());
      const script = buildWin32ToolWindowScript(hwnd, normalized);
      if (!script) {
        resolve(false);
        return;
      }
      const encoded = Buffer.from(script, "utf16le").toString("base64");
      const ps = spawn(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-EncodedCommand", encoded],
        { stdio: "ignore", windowsHide: true }
      );
      const timer = setTimeout(() => {
        try {
          ps.kill();
        } catch {}
        resolve(false);
      }, 2500);
      timer.unref?.();
      ps.once("error", () => {
        clearTimeout(timer);
        resolve(false);
      });
      ps.once("exit", (code) => {
        clearTimeout(timer);
        resolve(code === 0);
      });
    } catch {
      resolve(false);
    }
  }).finally(() => {
    win32ToolWindowPromise = null;
    const nextOptions = queuedWin32ToolWindowOptions;
    queuedWin32ToolWindowOptions = null;
    if (nextOptions && win && !win.isDestroyed()) {
      void enforceWin32ToolWindowStyle(win, nextOptions);
    }
  });
  return win32ToolWindowPromise;
}

function applyStealthWindowProperties(win) {
  if (!win || win.isDestroyed()) return;
  hideAppFromMacDock();
  try {
    win.setSkipTaskbar(true);
  } catch {}
  try {
    win.setMinimizable(false);
  } catch {}
  try {
    win.setMaximizable(false);
  } catch {}
  try {
    win.setAlwaysOnTop(userAlwaysOnTop, userAlwaysOnTop ? "screen-saver" : "normal");
  } catch {
    try {
      win.setAlwaysOnTop(userAlwaysOnTop);
    } catch {}
  }
  try {
    win.setContentProtection(userContentProtection);
  } catch {}
  if (process.platform === "darwin") {
    try {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    } catch {}
  }
}

function getEffectiveOpacityForUrl(rawUrl) {
  return getEffectiveWindowOpacity({
    url: rawUrl,
    workspaceOpacity,
    workspaceActive: workspaceUiActive
  });
}

function syncWorkspaceWindowGeometry(win, shouldUseSquare) {
  if (!win || win.isDestroyed()) return;
  const targetSquare = Boolean(shouldUseSquare);
  if (targetSquare === isSquareWorkspaceMode) return;
  try {
    const currentBounds = win.getBounds();
    const display = screen.getDisplayMatching(currentBounds) || screen.getPrimaryDisplay();
    const workArea = display?.workArea || { x: 0, y: 0, width: 1280, height: 800 };

    if (targetSquare) {
      normalBounds = currentBounds;
      const squareBounds = computeSquareWorkspaceBounds(
        currentBounds,
        workArea,
        SQUARE_WORKSPACE_WINDOW_SIZE
      );
      isSquareWorkspaceMode = true;
      win.setBounds(squareBounds, false);
      applyStealthWindowProperties(win);
    } else {
      isSquareWorkspaceMode = false;
      const restored = clampWindowBoundsToWorkArea(normalBounds, workArea);
      win.setBounds(restored, false);
      applyStealthWindowProperties(win);
    }
  } catch {}
}

function syncWindowOpacityForUrl(win, explicitUrl) {
  if (!win || win.isDestroyed()) return;
  const targetUrl = explicitUrl || win.webContents?.getURL?.() || "";
  const onWorkspace = isWorkspaceRoute(targetUrl);
  if (!onWorkspace) {
    workspaceUiActive = false;
  }
  syncWorkspaceWindowGeometry(win, workspaceUiActive && onWorkspace);
  if (stealthHidden) return;
  try {
    win.setOpacity(getEffectiveOpacityForUrl(targetUrl));
  } catch {}
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForWindowHidden(win) {
  if (!win || win.isDestroyed()) return;
  if (!win.isVisible()) {
    await sleep(75);
    return;
  }

  await new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      win.removeListener("hide", onHide);
      resolve();
    };
    const onHide = () => done();
    win.once("hide", onHide);
    try {
      win.setIgnoreMouseEvents(true);
    } catch {}
    win.setOpacity(0);
    win.hide();
    // Safety fallback if compositor event lags
    setTimeout(done, 240);
  });

  // Allow desktop compositor (DWM / Quartz / X11) to flush frame without the floating window
  await sleep(110);
}

function showStealthWindowInactive(win, options = {}) {
  if (!win || win.isDestroyed() || stealthHidden) return false;
  const activeUrl = win.webContents?.getURL?.() || serverUrl;
  const rawOpacity =
    typeof options.targetOpacity === "number"
      ? options.targetOpacity
      : getEffectiveOpacityForUrl(activeUrl);
  const plan = getInitialRevealPlan({
    targetOpacity: rawOpacity,
    userAlwaysOnTop,
    userContentProtection
  });

  hideAppFromMacDock();

  if (options.clampBoundsToWorkArea) {
    try {
      const workArea = getActiveDisplayWorkArea(win);
      const clamped = clampWindowBoundsToWorkArea(win.getBounds(), workArea);
      win.setBounds(clamped, false);
    } catch (err) {
      console.warn("Could not clamp window bounds before reveal:", err?.message || err);
    }
  }

  try {
    win.setSkipTaskbar(plan.skipTaskbar);
    win.setIgnoreMouseEvents(plan.ignoreMouseEvents);
    if (win.isMinimized()) {
      win.restore();
    }
    win.setOpacity(plan.preShowOpacity);
    win.showInactive();

    if (process.platform === "darwin") {
      try {
        win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
      } catch {}
    }

    if (plan.enforceTopmostAfterShow) {
      try {
        if (win.isAlwaysOnTop()) {
          win.setAlwaysOnTop(false);
        }
        win.setAlwaysOnTop(true, plan.alwaysOnTopLevel);
      } catch {
        try {
          win.setAlwaysOnTop(true);
        } catch {}
      }
    } else {
      try {
        win.setAlwaysOnTop(false);
      } catch {}
    }

    if (typeof win.moveTop === "function") {
      win.moveTop();
    }
    win.setSkipTaskbar(true);
    win.setContentProtection(plan.contentProtection);
    win.setOpacity(plan.opacity);
  } catch (err) {
    console.error("Failed during stealth showInactive reveal:", err);
    try {
      win.setSkipTaskbar(true);
      win.setIgnoreMouseEvents(false);
      win.setOpacity(plan.opacity);
      win.showInactive();
      if (typeof win.moveTop === "function") win.moveTop();
    } catch (fallbackErr) {
      console.error("Fallback stealth showInactive reveal failed:", fallbackErr);
      return false;
    }
  }

  void enforceWin32ToolWindowStyle(win, {
    alwaysOnTop: userAlwaysOnTop,
    ensureVisible: true
  });
  return true;
}

function restoreWindow(win, state) {
  if (!win || win.isDestroyed()) return;
  if (stealthHidden || !state.wasVisible) {
    try {
      win.setSkipTaskbar(true);
      win.setIgnoreMouseEvents(true);
      win.setOpacity(0);
      if (win.isVisible()) win.hide();
    } catch {}
    return;
  }
  const targetOpacity =
    typeof state.opacity === "number"
      ? state.opacity
      : getEffectiveOpacityForUrl(win.webContents?.getURL?.() || "");
  if (state.wasFocused) {
    try {
      win.setSkipTaskbar(true);
      win.setIgnoreMouseEvents(false);
      win.setOpacity(targetOpacity);
      win.show();
      applyStealthWindowProperties(win);
      win.setOpacity(targetOpacity);
      void enforceWin32ToolWindowStyle(win, {
        alwaysOnTop: userAlwaysOnTop,
        ensureVisible: true
      });
    } catch (err) {
      console.warn("Focused window restore fell back to showInactive:", err?.message || err);
      showStealthWindowInactive(win, { targetOpacity });
    }
    return;
  }
  showStealthWindowInactive(win, { targetOpacity });
}

async function captureVisibleScreenBuffer(win) {
  const bounds = win && !win.isDestroyed() ? win.getBounds() : { x: 0, y: 0, width: 900, height: 550 };
  const targetDisplay = screen.getDisplayMatching(bounds) || screen.getPrimaryDisplay();
  const scaleFactor = Math.max(1, targetDisplay?.scaleFactor || 1);
  const captureWidth = Math.min(Math.round((targetDisplay?.size?.width || 1920) * scaleFactor), 2560);
  const captureHeight = Math.min(Math.round((targetDisplay?.size?.height || 1080) * scaleFactor), 1440);

  let sources;
  try {
    sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: { width: captureWidth, height: captureHeight },
      fetchWindowIcons: false
    });
  } catch (err) {
    throw new Error(
      `Screen capture permission denied or unavailable: ${err?.message || "Check OS screen recording permissions."}`
    );
  }

  if (!Array.isArray(sources) || sources.length === 0) {
    throw new Error(
      "No display sources found for screen capture. Check OS Screen Recording permissions for AI Bridge."
    );
  }

  const targetId = String(targetDisplay?.id || "");
  const matchedSource =
    sources.find((s) => String(s.display_id || "") === targetId) || sources[0];

  if (!matchedSource || !matchedSource.thumbnail || matchedSource.thumbnail.isEmpty()) {
    throw new Error(
      "Captured screen image was empty. Grant Screen Recording permission in your OS settings and try again."
    );
  }

  const pngBuffer = matchedSource.thumbnail.toPNG();
  if (!Buffer.isBuffer(pngBuffer) || pngBuffer.length === 0) {
    throw new Error("Could not encode captured screen image in memory.");
  }

  return pngBuffer;
}

ipcMain.handle("ai-bridge:read-screen", async (event) => {
  if (captureInProgress) {
    return { ok: false, code: "CAPTURE_IN_PROGRESS", error: "Screen capture is already in progress." };
  }

  captureInProgress = true;
  const senderWin = BrowserWindow.fromWebContents(event.sender) || mainWin;
  let pngBuffer = null;

  try {
    const windowState = senderWin && !senderWin.isDestroyed()
      ? {
          wasVisible: senderWin.isVisible(),
          wasAlwaysOnTop: senderWin.isAlwaysOnTop(),
          wasFocused: senderWin.isFocused(),
          opacity: getEffectiveOpacityForUrl(senderWin.webContents?.getURL?.() || "")
        }
      : { wasVisible: true, wasAlwaysOnTop: true, wasFocused: true, opacity: 1 };

    try {
      await waitForWindowHidden(senderWin);
      pngBuffer = await captureVisibleScreenBuffer(senderWin);
    } finally {
      // Restore the floating window immediately after capture (even if capture failed)
      restoreWindow(senderWin, windowState);
    }

    const ocrResult = await extractTextFromImageBuffer(pngBuffer);
    pngBuffer = null;
    return ocrResult;
  } catch (err) {
    return {
      ok: false,
      code: err?.code || "READ_SCREEN_FAILED",
      error: err?.message || "Failed to capture or extract text from screen."
    };
  } finally {
    pngBuffer = null;
    captureInProgress = false;
  }
});

ipcMain.handle("ai-bridge:capture-screen-image", async (event) => {
  if (captureInProgress) {
    return { ok: false, code: "CAPTURE_IN_PROGRESS", error: "Screen capture is already in progress." };
  }
  captureInProgress = true;
  const senderWin = BrowserWindow.fromWebContents(event.sender) || mainWin;
  try {
    const windowState = senderWin && !senderWin.isDestroyed()
      ? {
          wasVisible: senderWin.isVisible(),
          wasAlwaysOnTop: senderWin.isAlwaysOnTop(),
          wasFocused: senderWin.isFocused(),
          opacity: getEffectiveOpacityForUrl(senderWin.webContents?.getURL?.() || "")
        }
      : { wasVisible: true, wasAlwaysOnTop: true, wasFocused: true, opacity: 1 };

    let pngBuffer = null;
    try {
      await waitForWindowHidden(senderWin);
      pngBuffer = await captureVisibleScreenBuffer(senderWin);
    } finally {
      restoreWindow(senderWin, windowState);
    }
    const imageDataUrl = `data:image/png;base64,${pngBuffer.toString("base64")}`;
    pngBuffer = null;
    return { ok: true, imageDataUrl };
  } catch (err) {
    return { ok: false, error: err?.message || "Could not capture screen image." };
  } finally {
    captureInProgress = false;
  }
});

ipcMain.handle("ai-bridge:set-workspace-active", (event, active, nextOpacity) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWin;
  const activeUrl = win && !win.isDestroyed() ? win.webContents?.getURL?.() || "" : "";
  const onWorkspaceRoute = isWorkspaceRoute(activeUrl);
  workspaceUiActive = Boolean(active) && onWorkspaceRoute;
  if (workspaceUiActive && nextOpacity !== undefined && nextOpacity !== null) {
    workspaceOpacity = clampWorkspaceOpacity(nextOpacity);
  }
  syncWindowOpacityForUrl(win, activeUrl);
  return {
    ok: true,
    active: workspaceUiActive,
    opacity: getEffectiveOpacityForUrl(activeUrl)
  };
});

ipcMain.handle("ai-bridge:set-opacity", (event, val) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWin;
  const activeUrl = win && !win.isDestroyed() ? win.webContents?.getURL?.() || "" : "";
  const clamped = clampWorkspaceOpacity(val);
  const applied = Boolean(win && !win.isDestroyed() && workspaceUiActive && isWorkspaceRoute(activeUrl));
  if (applied) {
    workspaceOpacity = clamped;
  }
  syncWindowOpacityForUrl(win, activeUrl);
  return {
    ok: true,
    opacity: applied ? clamped : 1,
    workspaceOpacity,
    applied
  };
});

ipcMain.handle("ai-bridge:set-always-on-top", (event, flag) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWin;
  userAlwaysOnTop = Boolean(flag);
  applyStealthWindowProperties(win);
  return { ok: true, alwaysOnTop: userAlwaysOnTop };
});

ipcMain.handle("ai-bridge:set-content-protection", (event, flag) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWin;
  userContentProtection = Boolean(flag);
  applyStealthWindowProperties(win);
  return { ok: true, contentProtection: userContentProtection };
});

ipcMain.handle("ai-bridge:set-compact-mode", (event, compact) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWin;
  if (!win || win.isDestroyed()) return { ok: false };
  const isCompact = Boolean(compact);
  const currentBounds = win.getBounds();
  const display = screen.getDisplayMatching(currentBounds) || screen.getPrimaryDisplay();
  const workArea = display?.workArea || { x: 0, y: 0, width: 1280, height: 800 };
  if (isCompact) {
    if (!isSquareWorkspaceMode && currentBounds.width > 540) {
      normalBounds = currentBounds;
    }
    const compactBounds = computeSquareWorkspaceBounds(currentBounds, workArea, 440);
    win.setBounds(compactBounds, true);
    applyStealthWindowProperties(win);
  } else if (workspaceUiActive && isWorkspaceRoute(win.webContents?.getURL?.() || "")) {
    const squareBounds = computeSquareWorkspaceBounds(
      currentBounds,
      workArea,
      SQUARE_WORKSPACE_WINDOW_SIZE
    );
    isSquareWorkspaceMode = true;
    win.setBounds(squareBounds, true);
    applyStealthWindowProperties(win);
  } else {
    isSquareWorkspaceMode = false;
    win.setBounds(clampWindowBoundsToWorkArea(normalBounds, workArea), true);
  }
  return { ok: true, compact: isCompact };
});

function checkServer() {
  return new Promise((resolve) => {
    const req = http.get(serverHealthUrl, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 500);
    });
    req.setTimeout(1500, () => req.destroy());
    req.on("error", () => resolve(false));
  });
}

async function ensureServerRunning() {
  if (await checkServer()) {
    console.log(`Backend server is already running on port ${serverPort}.`);
    return;
  }

  const distEntry = path.join(ROOT_DIR, "dist", "server.js");
  const tsxEntry = path.join(ROOT_DIR, "node_modules", "tsx", "dist", "cli.mjs");
  const hasDist = fs.existsSync(distEntry);
  const entry = hasDist ? distEntry : tsxEntry;
  const args = hasDist ? [entry] : [entry, "server.ts"];
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  if (hasDist) env.NODE_ENV = "production";

  console.log(`Starting ${hasDist ? "production" : "development"} backend on port ${serverPort}...`);
  serverProcess = spawn("node", args, {
    cwd: ROOT_DIR,
    env,
    stdio: "inherit",
    windowsHide: true
  });

  let childError = null;
  serverProcess.on("error", (err) => {
    childError = err;
    console.error("Failed to start server:", err);
  });

  const deadline = Date.now() + 90000;
  while (Date.now() < deadline) {
    if (await checkServer()) return;
    if (childError) throw childError;
    if (serverProcess.exitCode !== null) {
      throw new Error(`Backend server exited with code ${serverProcess.exitCode}.`);
    }
    await sleep(500);
  }
  throw new Error(`Backend did not become ready at ${serverHealthUrl} within 90 seconds.`);
}

function configureApplicationMenu() {
  if (process.platform === "darwin") {
    const template = [
      {
        label: app.name,
        submenu: [{ role: "hide" }, { role: "hideOthers" }, { role: "unhide" }, { type: "separator" }, { role: "quit" }]
      },
      {
        label: "Edit",
        submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }]
      }
    ];
    Menu.setApplicationMenu(Menu.buildFromTemplate(template));
    return;
  }
  Menu.setApplicationMenu(null);
}

function createWindow() {
  hideAppFromMacDock();
  const initialWorkArea = getActiveDisplayWorkArea(null);
  const initialBounds = buildInitialStealthWindowBounds(initialWorkArea, {
    width: 900,
    height: 550
  });
  normalBounds = initialBounds;

  const win = new BrowserWindow(
    buildStealthBrowserWindowOptions({
      platform: process.platform,
      preloadPath: path.join(__dirname, "preload.js"),
      iconPath: path.join(ROOT_DIR, "public", "window-icon.png"),
      initialBounds
    })
  );
  mainWin = win;
  stealthHidden = false;
  isSquareWorkspaceMode = false;

  if (process.platform !== "darwin") {
    try {
      win.setMenuBarVisibility(false);
    } catch {}
  }

  applyStealthWindowProperties(win);

  const reassertStealthWindow = () => {
    if (win.isDestroyed()) return;
    try {
      win.setSkipTaskbar(true);
      if (userAlwaysOnTop) {
        win.setAlwaysOnTop(true, "screen-saver");
      }
      if (!isSquareWorkspaceMode) {
        const b = win.getBounds();
        if (b && b.width >= 320 && b.height >= 360) {
          normalBounds = b;
        }
      }
    } catch {}
  };
  for (const evt of ["show", "focus", "blur", "restore", "move", "resize"]) {
    win.on(evt, reassertStealthWindow);
  }
  win.on("closed", () => {
    mainWin = null;
    isSquareWorkspaceMode = false;
  });

  // Keep all desktop shortcuts responsive while the overlay is focused even when Windows
  // or another app has already claimed a global RegisterHotKey accelerator.
  win.webContents.on("before-input-event", (event, input) => {
    const activeUrl = win.webContents?.getURL?.() || "";
    const action = resolveBeforeInputShortcut(input, {
      workspaceOpacityEligible: workspaceUiActive && isWorkspaceRoute(activeUrl)
    });
    if (action) {
      event.preventDefault();
      dispatchDesktopShortcut(action);
    }
  });

  let initialWindowShown = false;
  let initialRevealInProgress = false;
  const revealInitialWindow = async () => {
    if (initialWindowShown || initialRevealInProgress || win.isDestroyed() || stealthHidden) return;
    initialRevealInProgress = true;
    try {
      applyStealthWindowProperties(win);
      await Promise.race([
        enforceWin32ToolWindowStyle(win, { alwaysOnTop: userAlwaysOnTop, ensureVisible: false }),
        sleep(250)
      ]);
      if (win.isDestroyed() || stealthHidden) return;
      const shown = showStealthWindowInactive(win, {
        clampBoundsToWorkArea: true
      });
      if (shown) {
        initialWindowShown = true;
        syncWindowOpacityForUrl(win);
        console.log("Desktop window revealed via showInactive (hidden from taskbar).");
      }
    } finally {
      initialRevealInProgress = false;
    }
  };

  win.webContents.on("did-navigate", (_event, url) => {
    syncWindowOpacityForUrl(win, url);
    reassertStealthWindow();
  });
  win.webContents.on("did-navigate-in-page", (_event, url) => {
    syncWindowOpacityForUrl(win, url);
  });
  win.webContents.on("did-finish-load", () => {
    const loadedUrl = win.webContents.getURL();
    syncWindowOpacityForUrl(win, loadedUrl);
    reassertStealthWindow();
    if (!stealthHidden && (!initialWindowShown || !win.isVisible())) {
      void revealInitialWindow();
    }
    console.log(`Desktop UI loaded from ${loadedUrl}`);
  });
  win.webContents.on("did-fail-load", (_event, code, description, url) => {
    console.error(`Desktop UI failed to load ${url}: ${description} (${code})`);
    void revealInitialWindow();
  });

  win.once("ready-to-show", () => {
    void revealInitialWindow();
  });
  setTimeout(() => {
    if (!win.isDestroyed() && !stealthHidden && (!initialWindowShown || !win.isVisible())) {
      void revealInitialWindow();
    }
  }, 1200);

  // Enforce Win32 WS_EX_TOOLWINDOW immediately while still unshown
  void enforceWin32ToolWindowStyle(win, { alwaysOnTop: userAlwaysOnTop, ensureVisible: false });

  win.loadURL(serverUrl);
}

function dispatchDesktopShortcut(action) {
  const now = Date.now();
  if (shouldSkipShortcutDispatch(lastShortcutDispatch, action, now)) return;
  lastShortcutDispatch = { action, at: now };
  console.log(`Shortcut triggered: ${action}`);
  const win = mainWin && !mainWin.isDestroyed() ? mainWin : null;
  if (action === "toggle-window") {
    if (!win) return;
    const activeUrl = win.webContents?.getURL?.() || "";
    const isCurrentlyHidden = stealthHidden || !win.isVisible();
    const plan = getStealthTogglePlan({
      isHidden: isCurrentlyHidden,
      isMinimized: win.isMinimized(),
      targetOpacity: getEffectiveOpacityForUrl(activeUrl),
      userAlwaysOnTop,
      userContentProtection
    });
    stealthHidden = plan.nextHidden;
    if (plan.mode === "hide") {
      try {
        win.setSkipTaskbar(true);
        win.setIgnoreMouseEvents(true);
        win.setOpacity(0);
        win.hide();
      } catch {}
    } else {
      showStealthWindowInactive(win, { targetOpacity: plan.opacity });
    }
    return;
  }
  if (action === "quit-app") { app.quit(); return; }
  if (action === "relaunch-app") {
    if (process.env.QR_DEV_RUNNER === "1") {
      console.log("Requesting a clean desktop relaunch through the dev runner.");
      app.exit(42);
    } else {
      const restartAfterBackendStops = () => {
        if (serverProcess && serverProcess.exitCode === null) {
          serverProcess.once("exit", () => {
            serverProcess = null;
            app.relaunch();
            app.quit();
          });
          serverProcess.kill();
        } else {
          app.relaunch();
          app.quit();
        }
      };
      restartAfterBackendStops();
    }
    return;
  }
  if (!win) return;
  if (action === "opacity-increase" || action === "opacity-decrease") {
    const activeUrl = win.webContents?.getURL?.() || "";
    if (!workspaceUiActive || !isWorkspaceRoute(activeUrl)) {
      syncWindowOpacityForUrl(win, activeUrl);
      return;
    }
    workspaceOpacity = stepWorkspaceOpacity(
      workspaceOpacity,
      action === "opacity-increase" ? 0.05 : -0.05
    );
    if (!stealthHidden) {
      win.setOpacity(workspaceOpacity);
    }
    win.webContents.send("ai-bridge:shortcut", action, workspaceOpacity);
    return;
  }
  if (action.startsWith("move-window-")) {
    const bounds = win.getBounds();
    const workArea = screen.getDisplayMatching(bounds).workArea;
    const nextPos = computeMovedBounds(bounds, workArea, action, 24);
    win.setPosition(nextPos.x, nextPos.y);
    return;
  }
  win.webContents.send("ai-bridge:shortcut", action);
}

function registerDesktopShortcuts() {
  globalShortcut.unregisterAll();
  for (const [accel, action] of GLOBAL_SHORTCUT_BINDINGS) {
    try {
      const registered = globalShortcut.register(accel, () => dispatchDesktopShortcut(action));
      if (!registered) console.warn(`Global shortcut unavailable (possibly already in use): ${accel}`);
      else console.log(`Global shortcut registered: ${accel}`);
    } catch (error) { console.warn(`Could not register global shortcut ${accel}: ${error.message}`); }
  }
}

ipcMain.handle("ai-bridge:get-listen-capabilities", () => ({
  ok: true,
  isElectron: true,
  autoAllowSystemAudio: true,
  platform: process.platform
}));

app.whenReady().then(async () => {
  hideAppFromMacDock();
  configureApplicationMenu();
  // Automatically grant media and display-capture permissions in the Desktop App (no prompt blocking)
  if (session?.defaultSession?.setPermissionCheckHandler) {
    session.defaultSession.setPermissionCheckHandler((_webContents, permission) => {
      if (
        permission === "media" ||
        permission === "display-capture" ||
        permission === "audioCapture" ||
        permission === "speaker-selection"
      ) {
        return true;
      }
      return true;
    });
  }

  if (session?.defaultSession?.setPermissionRequestHandler) {
    session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => {
      callback(true);
    });
  }

  // Automatically allow getDisplayMedia with pure OS system loopback audio
  // (captures Google Meet/Zoom/Teams/opponent audio even when using earphones or Bluetooth earbuds, with zero outside room noise)
  if (session?.defaultSession?.setDisplayMediaRequestHandler) {
    session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
      try {
        const sources = await desktopCapturer.getSources({
          types: ["screen"],
          thumbnailSize: { width: 1, height: 1 },
          fetchWindowIcons: false
        });
        if (sources.length > 0) {
          callback({ video: sources[0], audio: "loopback" });
        } else {
          callback({});
        }
      } catch {
        callback({});
      }
    });
  }
  try {
    await ensureServerRunning();
    createWindow();
  } catch (err) {
    electron.dialog.showErrorBox(
      "AI Bridge could not start",
      `${err?.message || "The local backend failed to start."}\n\nCheck the terminal output and your project dependencies, then try again.`
    );
    app.quit();
    return;
  }
  registerDesktopShortcuts();
});

app.on("browser-window-created", (_event, win) => {
  hideAppFromMacDock();
  try {
    win.setSkipTaskbar(true);
  } catch {}
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("will-quit", async () => {
  globalShortcut.unregisterAll();
  await terminateOcrWorker();
  if (serverProcess) {
    serverProcess.kill();
  }
});

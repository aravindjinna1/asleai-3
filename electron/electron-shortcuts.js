const REPEATABLE_SHORTCUT_ACTIONS = new Set([
  "move-window-up",
  "move-window-down",
  "move-window-left",
  "move-window-right",
  "opacity-increase",
  "opacity-decrease"
]);

const GLOBAL_SHORTCUT_BINDINGS = [
  ["Alt+L", "toggle-listen"],
  ["Alt+V", "toggle-mic"],
  ["Alt+A", "ask-last-30s"],
  ["Alt+R", "read-screen"],
  ["Alt+X", "clear-input"],
  ["Alt+M", "toggle-menu"],
  ["Alt+H", "toggle-window"],
  ["CommandOrControl+Return", "send-prompt"],
  ["CommandOrControl+Shift+Return", "analyze-screen"],
  ["CommandOrControl+Alt+Return", "chat-mode"],
  ["CommandOrControl+Shift+S", "capture-screen"],
  ["CommandOrControl+Delete", "delete-last-screenshot"],
  ["CommandOrControl+/", "toggle-window"],
  ["CommandOrControl+numdiv", "toggle-window"],
  ["CommandOrControl+Q", "quit-app"],
  ["CommandOrControl+Shift+R", "relaunch-app"],
  ["CommandOrControl+Shift+Up", "move-window-up"],
  ["CommandOrControl+Shift+Down", "move-window-down"],
  ["CommandOrControl+Shift+Left", "move-window-left"],
  ["CommandOrControl+Shift+Right", "move-window-right"],
  ["CommandOrControl+Plus", "opacity-increase"],
  ["CommandOrControl+Shift+=", "opacity-increase"],
  ["CommandOrControl+=", "opacity-increase"],
  ["CommandOrControl+numadd", "opacity-increase"],
  ["CommandOrControl+-", "opacity-decrease"],
  ["CommandOrControl+Shift+-", "opacity-decrease"],
  ["CommandOrControl+numsub", "opacity-decrease"]
];

function resolveBeforeInputShortcut(input, options = {}) {
  if (!input || input.type !== "keyDown") return null;

  const ctrlOrMeta = Boolean(input.control || input.meta);
  const shift = Boolean(input.shift);
  const alt = Boolean(input.alt);
  const isAutoRepeat = Boolean(input.isAutoRepeat);
  const key = String(input.key || "").toLowerCase();
  const code = String(input.code || "");
  const workspaceOpacityEligible = Boolean(options.workspaceOpacityEligible);

  let action = null;

  if (alt && !ctrlOrMeta && !shift) {
    if (code === "KeyL" || key === "l") action = "toggle-listen";
    else if (code === "KeyV" || key === "v") action = "toggle-mic";
    else if (code === "KeyA" || key === "a") action = "ask-last-30s";
    else if (code === "KeyR" || key === "r") action = "read-screen";
    else if (code === "KeyX" || key === "x") action = "clear-input";
    else if (code === "KeyM" || key === "m") action = "toggle-menu";
    else if (code === "KeyH" || key === "h") action = "toggle-window";
  } else if (ctrlOrMeta) {
    const isEnter = code === "Enter" || code === "NumpadEnter" || key === "enter";
    if (isEnter && !shift && !alt) action = "send-prompt";
    else if (isEnter && shift && !alt) action = "analyze-screen";
    else if (isEnter && alt && !shift) action = "chat-mode";
    else if ((code === "KeyS" || key === "s") && shift && !alt) action = "capture-screen";
    else if ((code === "Delete" || key === "delete") && !shift && !alt) action = "delete-last-screenshot";
    else if ((code === "Slash" || code === "NumpadDivide" || key === "/") && !shift && !alt) action = "toggle-window";
    else if ((code === "KeyQ" || key === "q") && !shift && !alt) action = "quit-app";
    else if ((code === "KeyR" || key === "r") && shift && !alt) action = "relaunch-app";
    else if ((code === "ArrowUp" || key === "arrowup") && shift && !alt) action = "move-window-up";
    else if ((code === "ArrowDown" || key === "arrowdown") && shift && !alt) action = "move-window-down";
    else if ((code === "ArrowLeft" || key === "arrowleft") && shift && !alt) action = "move-window-left";
    else if ((code === "ArrowRight" || key === "arrowright") && shift && !alt) action = "move-window-right";
    else if (
      workspaceOpacityEligible &&
      !alt &&
      (code === "Equal" ||
        code === "NumpadAdd" ||
        key === "+" ||
        key === "plus" ||
        key === "=" ||
        key === "add")
    ) {
      action = "opacity-increase";
    } else if (
      workspaceOpacityEligible &&
      !alt &&
      (code === "Minus" ||
        code === "NumpadSubtract" ||
        key === "-" ||
        key === "_" ||
        key === "minus" ||
        key === "subtract")
    ) {
      action = "opacity-decrease";
    }
  }

  if (!action) return null;
  if (isAutoRepeat && !REPEATABLE_SHORTCUT_ACTIONS.has(action)) {
    return null;
  }
  return action;
}

function shouldSkipShortcutDispatch(lastDispatch, action, now = Date.now()) {
  if (!lastDispatch || lastDispatch.action !== action) return false;
  const windowMs = REPEATABLE_SHORTCUT_ACTIONS.has(action) ? 40 : 180;
  return now - Number(lastDispatch.at || 0) < windowMs;
}

function clampVisibleWindowOpacity(value, fallback = 1) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0.35, Math.min(1, Math.round(numeric * 100) / 100));
}

function getInitialRevealPlan({
  targetOpacity = 1,
  userAlwaysOnTop = true,
  userContentProtection = true
} = {}) {
  const visibleOpacity = clampVisibleWindowOpacity(targetOpacity, 1);
  return {
    nextHidden: false,
    mode: "show-inactive",
    shouldFocus: false,
    skipTaskbar: true,
    ignoreMouseEvents: false,
    preShowOpacity: visibleOpacity,
    opacity: visibleOpacity,
    alwaysOnTop: Boolean(userAlwaysOnTop),
    alwaysOnTopLevel: userAlwaysOnTop ? "screen-saver" : "normal",
    contentProtection: Boolean(userContentProtection),
    enforceTopmostAfterShow: Boolean(userAlwaysOnTop)
  };
}

function getStealthTogglePlan({
  isHidden,
  isMinimized = false,
  targetOpacity = 1,
  userAlwaysOnTop = true,
  userContentProtection = true
}) {
  if (!isHidden) {
    return {
      nextHidden: true,
      mode: "hide",
      shouldMinimize: false,
      shouldFocus: false,
      skipTaskbar: true,
      ignoreMouseEvents: true,
      opacity: 0
    };
  }

  return {
    nextHidden: false,
    mode: "show-inactive",
    shouldMinimize: false,
    shouldRestoreIfMinimizedExternally: Boolean(isMinimized),
    shouldFocus: false,
    skipTaskbar: true,
    ignoreMouseEvents: false,
    opacity: clampVisibleWindowOpacity(targetOpacity, 1),
    alwaysOnTop: Boolean(userAlwaysOnTop),
    alwaysOnTopLevel: userAlwaysOnTop ? "screen-saver" : "normal",
    contentProtection: Boolean(userContentProtection)
  };
}

const SQUARE_WORKSPACE_WINDOW_SIZE = 520;

function clampWindowBoundsToWorkArea(bounds, workArea) {
  const minX = Number(workArea?.x || 0);
  const minY = Number(workArea?.y || 0);
  const areaW = Math.max(320, Number(workArea?.width || 1280));
  const areaH = Math.max(360, Number(workArea?.height || 800));
  const width = Math.max(320, Math.min(areaW, Math.round(Number(bounds?.width || 900))));
  const height = Math.max(360, Math.min(areaH, Math.round(Number(bounds?.height || 550))));
  const maxX = minX + areaW - width;
  const maxY = minY + areaH - height;
  const rawX = Number.isFinite(Number(bounds?.x))
    ? Number(bounds.x)
    : minX + Math.round((areaW - width) / 2);
  const rawY = Number.isFinite(Number(bounds?.y))
    ? Number(bounds.y)
    : minY + Math.round((areaH - height) / 2);
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, rawX))),
    y: Math.round(Math.max(minY, Math.min(maxY, rawY))),
    width,
    height
  };
}

function buildInitialStealthWindowBounds(workArea, defaultSize = { width: 900, height: 550 }) {
  return clampWindowBoundsToWorkArea(
    {
      width: Number(defaultSize?.width || 900),
      height: Number(defaultSize?.height || 550)
    },
    workArea
  );
}

function computeSquareWorkspaceBounds(currentBounds, workArea, targetSize = SQUARE_WORKSPACE_WINDOW_SIZE) {
  const minX = Number(workArea?.x || 0);
  const minY = Number(workArea?.y || 0);
  const areaW = Math.max(360, Number(workArea?.width || 1280));
  const areaH = Math.max(360, Number(workArea?.height || 800));
  const maxSquare = Math.max(360, Math.min(areaW - 24, areaH - 24));
  const size = Math.round(Math.max(360, Math.min(targetSize, maxSquare)));
  const curW = Number(currentBounds?.width || size);
  const curH = Number(currentBounds?.height || size);
  const curX = Number.isFinite(Number(currentBounds?.x))
    ? Number(currentBounds.x)
    : minX + Math.round((areaW - curW) / 2);
  const curY = Number.isFinite(Number(currentBounds?.y))
    ? Number(currentBounds.y)
    : minY + Math.round((areaH - curH) / 2);
  const centeredX = curX + Math.round((curW - size) / 2);
  const centeredY = curY + Math.round((curH - size) / 2);
  const maxX = minX + areaW - size;
  const maxY = minY + areaH - size;
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, centeredX))),
    y: Math.round(Math.max(minY, Math.min(maxY, centeredY))),
    width: size,
    height: size
  };
}

function computeMovedBounds(bounds, workArea, action, step = 24) {
  const offsets = {
    "move-window-left": [-step, 0],
    "move-window-right": [step, 0],
    "move-window-up": [0, -step],
    "move-window-down": [0, step]
  };
  const [dx, dy] = offsets[action] || [0, 0];
  const minX = Number(workArea?.x || 0);
  const minY = Number(workArea?.y || 0);
  const maxX = Math.max(minX, minX + Number(workArea?.width || 0) - Number(bounds?.width || 0));
  const maxY = Math.max(minY, minY + Number(workArea?.height || 0) - Number(bounds?.height || 0));
  return {
    x: Math.round(Math.max(minX, Math.min(maxX, Number(bounds?.x || 0) + dx))),
    y: Math.round(Math.max(minY, Math.min(maxY, Number(bounds?.y || 0) + dy)))
  };
}

function buildStealthOwnerWindowOptions(platform = process.platform) {
  if (platform !== "win32") return null;
  return {
    width: 0,
    height: 0,
    x: -32000,
    y: -32000,
    show: false,
    frame: false,
    transparent: true,
    skipTaskbar: true,
    focusable: false,
    minimizable: false,
    maximizable: false,
    resizable: false,
    hasShadow: false
  };
}

function buildStealthBrowserWindowOptions({
  platform = process.platform,
  preloadPath,
  iconPath,
  initialBounds = null
}) {
  const options = {
    title: "Quick Round AI",
    icon: iconPath,
    width: Number(initialBounds?.width || 900),
    height: Number(initialBounds?.height || 550),
    show: false,
    skipTaskbar: true,
    transparent: false,
    backgroundColor: "#0b1120",
    frame: false,
    autoHideMenuBar: true,
    alwaysOnTop: true,
    minimizable: false,
    maximizable: false,
    resizable: true,
    minWidth: 320,
    minHeight: 360,
    maxWidth: 1920,
    maxHeight: 1080,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  };
  if (Number.isFinite(Number(initialBounds?.x)) && Number.isFinite(Number(initialBounds?.y))) {
    options.x = Math.round(Number(initialBounds.x));
    options.y = Math.round(Number(initialBounds.y));
  }
  // Never attach an unshown 0x0 offscreen parent window: on Win32/Electron it can suppress
  // showInactive() rendering and clip/occlude the child. Taskbar & Alt+Tab hiding is handled
  // directly via skipTaskbar + WS_EX_TOOLWINDOW (& ~WS_EX_APPWINDOW).
  void platform;
  return options;
}

function parseNativeWindowHandle(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  let value = 0n;
  if (buf.length >= 8) {
    value = buf.readBigUInt64LE(0);
  } else {
    value = BigInt(buf.readUInt32LE(0));
  }
  return value > 0n ? value.toString() : null;
}

function buildWin32ToolWindowScript(hwndDecimal, options = {}) {
  const clean = String(hwndDecimal || "").trim();
  if (!/^[1-9]\d*$/.test(clean)) return null;
  const alwaysOnTop = options.alwaysOnTop !== false;
  const ensureVisible = Boolean(options.ensureVisible);
  const insertAfterExpr = alwaysOnTop ? "new IntPtr(-1)" : "IntPtr.Zero";
  const zOrderFlag = alwaysOnTop ? "" : " | 0x0004";
  const showFlag = ensureVisible ? " | 0x0040" : "";
  return [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -TypeDefinition @'",
    "using System;",
    "using System.Runtime.InteropServices;",
    "public static class QrWin32Stealth {",
    "  [DllImport(\"user32.dll\", EntryPoint=\"GetWindowLongPtrW\")]",
    "  private static extern IntPtr GetWindowLongPtr64(IntPtr hWnd, int nIndex);",
    "  [DllImport(\"user32.dll\", EntryPoint=\"SetWindowLongPtrW\")]",
    "  private static extern IntPtr SetWindowLongPtr64(IntPtr hWnd, int nIndex, IntPtr dwNewLong);",
    "  [DllImport(\"user32.dll\", EntryPoint=\"GetWindowLongW\")]",
    "  private static extern int GetWindowLong32(IntPtr hWnd, int nIndex);",
    "  [DllImport(\"user32.dll\", EntryPoint=\"SetWindowLongW\")]",
    "  private static extern int SetWindowLong32(IntPtr hWnd, int nIndex, int dwNewLong);",
    "  [DllImport(\"user32.dll\", SetLastError=true)]",
    "  public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);",
    "  public static void ApplyToolWindow(string hwndText) {",
    "    IntPtr hWnd = new IntPtr(unchecked((long)ulong.Parse(hwndText)));",
    "    const int GWL_EXSTYLE = -20;",
    "    const long WS_EX_TOOLWINDOW = 0x00000080L;",
    "    const long WS_EX_APPWINDOW = 0x00040000L;",
    `    const uint SWP_FLAGS = 0x0001 | 0x0002 | 0x0010 | 0x0020${zOrderFlag}${showFlag};`,
    "    long exStyle = IntPtr.Size == 8 ? GetWindowLongPtr64(hWnd, GWL_EXSTYLE).ToInt64() : (long)GetWindowLong32(hWnd, GWL_EXSTYLE);",
    "    long next = (exStyle | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW;",
    "    if (IntPtr.Size == 8) SetWindowLongPtr64(hWnd, GWL_EXSTYLE, new IntPtr(next));",
    "    else SetWindowLong32(hWnd, GWL_EXSTYLE, unchecked((int)next));",
    `    SetWindowPos(hWnd, ${insertAfterExpr}, 0, 0, 0, 0, SWP_FLAGS);`,
    "  }",
    "}",
    "'@",
    `[QrWin32Stealth]::ApplyToolWindow('${clean}')`
  ].join("\n");
}

const RESTORE_FLOATER_SIZE = {
  width: 36,
  height: 36
};

function buildRestoreFloaterShapeRects(floaterSize = RESTORE_FLOATER_SIZE) {
  const width = Math.max(24, Math.round(Number(floaterSize?.width || RESTORE_FLOATER_SIZE.width)));
  const height = Math.max(24, Math.round(Number(floaterSize?.height || RESTORE_FLOATER_SIZE.height)));
  return [{ x: 0, y: 0, width, height }];
}

function buildDefaultRestoreFloaterBounds(
  mainBounds,
  workArea,
  floaterSize = RESTORE_FLOATER_SIZE
) {
  const width = Math.max(24, Math.round(Number(floaterSize?.width || RESTORE_FLOATER_SIZE.width)));
  const height = Math.max(24, Math.round(Number(floaterSize?.height || RESTORE_FLOATER_SIZE.height)));
  const minX = Number(workArea?.x || 0);
  const minY = Number(workArea?.y || 0);
  const areaW = Math.max(width, Number(workArea?.width || 1280));
  const areaH = Math.max(height, Number(workArea?.height || 800));
  const maxX = minX + areaW - width;
  const maxY = minY + areaH - height;

  const hasMainBounds =
    mainBounds &&
    Number.isFinite(Number(mainBounds.x)) &&
    Number.isFinite(Number(mainBounds.y)) &&
    Number(mainBounds.width) > 0;

  const targetX = hasMainBounds
    ? Number(mainBounds.x) + Number(mainBounds.width) - width - 14
    : maxX - 24;
  const targetY = hasMainBounds ? Number(mainBounds.y) + 12 : minY + 24;

  return {
    x: Math.round(Math.max(minX, Math.min(maxX, targetX))),
    y: Math.round(Math.max(minY, Math.min(maxY, targetY))),
    width,
    height
  };
}

function computeDraggedFloaterBounds({ startBounds, dx = 0, dy = 0, workArea }) {
  const width = Math.max(24, Math.round(Number(startBounds?.width || RESTORE_FLOATER_SIZE.width)));
  const height = Math.max(24, Math.round(Number(startBounds?.height || RESTORE_FLOATER_SIZE.height)));
  const minX = Number(workArea?.x || 0);
  const minY = Number(workArea?.y || 0);
  const areaW = Math.max(width, Number(workArea?.width || 1280));
  const areaH = Math.max(height, Number(workArea?.height || 800));
  const maxX = minX + areaW - width;
  const maxY = minY + areaH - height;

  const rawX = Number(startBounds?.x || minX) + Number(dx || 0);
  const rawY = Number(startBounds?.y || minY) + Number(dy || 0);

  return {
    x: Math.round(Math.max(minX, Math.min(maxX, rawX))),
    y: Math.round(Math.max(minY, Math.min(maxY, rawY))),
    width,
    height
  };
}

function buildRestoreFloaterWindowOptions({ preloadPath, initialBounds = null }) {
  const width = Math.round(Number(initialBounds?.width || RESTORE_FLOATER_SIZE.width));
  const height = Math.round(Number(initialBounds?.height || RESTORE_FLOATER_SIZE.height));
  const options = {
    title: "Quick Round AI Restore",
    width,
    height,
    minWidth: width,
    minHeight: height,
    maxWidth: width,
    maxHeight: height,
    useContentSize: true,
    show: false,
    skipTaskbar: true,
    transparent: true,
    backgroundColor: "#00000000",
    frame: false,
    thickFrame: false,
    roundedCorners: false,
    hasShadow: false,
    autoHideMenuBar: true,
    alwaysOnTop: true,
    focusable: false,
    minimizable: false,
    maximizable: false,
    resizable: false,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  };
  if (Number.isFinite(Number(initialBounds?.x)) && Number.isFinite(Number(initialBounds?.y))) {
    options.x = Math.round(Number(initialBounds.x));
    options.y = Math.round(Number(initialBounds.y));
  }
  return options;
}

module.exports = {
  REPEATABLE_SHORTCUT_ACTIONS,
  GLOBAL_SHORTCUT_BINDINGS,
  SQUARE_WORKSPACE_WINDOW_SIZE,
  RESTORE_FLOATER_SIZE,
  resolveBeforeInputShortcut,
  shouldSkipShortcutDispatch,
  clampVisibleWindowOpacity,
  getInitialRevealPlan,
  getStealthTogglePlan,
  clampWindowBoundsToWorkArea,
  buildInitialStealthWindowBounds,
  computeSquareWorkspaceBounds,
  computeMovedBounds,
  buildStealthOwnerWindowOptions,
  buildStealthBrowserWindowOptions,
  buildRestoreFloaterShapeRects,
  buildDefaultRestoreFloaterBounds,
  computeDraggedFloaterBounds,
  buildRestoreFloaterWindowOptions,
  parseNativeWindowHandle,
  buildWin32ToolWindowScript
};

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
    opacity: targetOpacity,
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
  parentWin = null
}) {
  const options = {
    title: "Quick Round AI",
    icon: iconPath,
    width: 900,
    height: 550,
    show: false,
    skipTaskbar: true,
    transparent: false,
    frame: true,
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
  if (platform === "win32" && parentWin) {
    options.parent = parentWin;
  }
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

function buildWin32ToolWindowScript(hwndDecimal) {
  const clean = String(hwndDecimal || "").trim();
  if (!/^[1-9]\d*$/.test(clean)) return null;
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
    "    const uint SWP_FLAGS = 0x0001 | 0x0002 | 0x0004 | 0x0010 | 0x0020;",
    "    long exStyle = IntPtr.Size == 8 ? GetWindowLongPtr64(hWnd, GWL_EXSTYLE).ToInt64() : (long)GetWindowLong32(hWnd, GWL_EXSTYLE);",
    "    long next = (exStyle | WS_EX_TOOLWINDOW) & ~WS_EX_APPWINDOW;",
    "    if (IntPtr.Size == 8) SetWindowLongPtr64(hWnd, GWL_EXSTYLE, new IntPtr(next));",
    "    else SetWindowLong32(hWnd, GWL_EXSTYLE, unchecked((int)next));",
    "    SetWindowPos(hWnd, IntPtr.Zero, 0, 0, 0, 0, SWP_FLAGS);",
    "  }",
    "}",
    "'@",
    `[QrWin32Stealth]::ApplyToolWindow('${clean}')`
  ].join("\n");
}

module.exports = {
  REPEATABLE_SHORTCUT_ACTIONS,
  GLOBAL_SHORTCUT_BINDINGS,
  SQUARE_WORKSPACE_WINDOW_SIZE,
  resolveBeforeInputShortcut,
  shouldSkipShortcutDispatch,
  getStealthTogglePlan,
  clampWindowBoundsToWorkArea,
  computeSquareWorkspaceBounds,
  computeMovedBounds,
  buildStealthOwnerWindowOptions,
  buildStealthBrowserWindowOptions,
  parseNativeWindowHandle,
  buildWin32ToolWindowScript
};

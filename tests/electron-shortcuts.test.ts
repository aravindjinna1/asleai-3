import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const shortcuts = require("../electron/electron-shortcuts.js") as {
  REPEATABLE_SHORTCUT_ACTIONS: Set<string>;
  GLOBAL_SHORTCUT_BINDINGS: Array<[string, string]>;
  resolveBeforeInputShortcut: (
    input: {
      type?: string;
      key?: string;
      code?: string;
      control?: boolean;
      meta?: boolean;
      shift?: boolean;
      alt?: boolean;
      isAutoRepeat?: boolean;
    },
    options?: { workspaceOpacityEligible?: boolean }
  ) => string | null;
  shouldSkipShortcutDispatch: (
    lastDispatch: { action: string; at: number } | null | undefined,
    action: string,
    now?: number
  ) => boolean;
  getInitialRevealPlan: (opts?: {
    targetOpacity?: number;
    userAlwaysOnTop?: boolean;
    userContentProtection?: boolean;
  }) => {
    nextHidden: boolean;
    mode: "show-inactive";
    shouldFocus: boolean;
    skipTaskbar: boolean;
    ignoreMouseEvents: boolean;
    preShowOpacity: number;
    opacity: number;
    alwaysOnTop: boolean;
    alwaysOnTopLevel: string;
    contentProtection: boolean;
    enforceTopmostAfterShow: boolean;
  };
  getStealthTogglePlan: (opts: {
    isHidden: boolean;
    isMinimized?: boolean;
    targetOpacity?: number;
    userAlwaysOnTop?: boolean;
    userContentProtection?: boolean;
  }) => {
    nextHidden: boolean;
    mode: "hide" | "show-inactive";
    shouldMinimize: boolean;
    shouldRestoreIfMinimizedExternally?: boolean;
    shouldFocus: boolean;
    skipTaskbar: boolean;
    ignoreMouseEvents: boolean;
    opacity: number;
    alwaysOnTop?: boolean;
    alwaysOnTopLevel?: string;
    contentProtection?: boolean;
  };
  SQUARE_WORKSPACE_WINDOW_SIZE: number;
  clampWindowBoundsToWorkArea: (
    bounds: { x?: number; y?: number; width?: number; height?: number },
    workArea: { x: number; y: number; width: number; height: number }
  ) => { x: number; y: number; width: number; height: number };
  buildInitialStealthWindowBounds: (
    workArea: { x: number; y: number; width: number; height: number },
    defaultSize?: { width?: number; height?: number }
  ) => { x: number; y: number; width: number; height: number };
  computeSquareWorkspaceBounds: (
    currentBounds: { x?: number; y?: number; width?: number; height?: number },
    workArea: { x: number; y: number; width: number; height: number },
    targetSize?: number
  ) => { x: number; y: number; width: number; height: number };
  computeMovedBounds: (
    bounds: { x: number; y: number; width: number; height: number },
    workArea: { x: number; y: number; width: number; height: number },
    action: string,
    step?: number
  ) => { x: number; y: number };
  buildStealthOwnerWindowOptions: (platform?: string) => Record<string, unknown> | null;
  buildStealthBrowserWindowOptions: (opts: {
    platform?: string;
    preloadPath: string;
    iconPath: string;
    initialBounds?: { x?: number; y?: number; width?: number; height?: number } | null;
  }) => Record<string, unknown>;
  parseNativeWindowHandle: (buf: Buffer) => string | null;
  buildWin32ToolWindowScript: (
    hwndDecimal: string | null,
    options?: { alwaysOnTop?: boolean; ensureVisible?: boolean }
  ) => string | null;
  RESTORE_FLOATER_SIZE: { width: number; height: number };
  buildDefaultRestoreFloaterBounds: (
    mainBounds: { x?: number; y?: number; width?: number; height?: number } | null,
    workArea: { x: number; y: number; width: number; height: number },
    floaterSize?: { width?: number; height?: number }
  ) => { x: number; y: number; width: number; height: number };
  computeDraggedFloaterBounds: (opts: {
    startBounds: { x: number; y: number; width?: number; height?: number };
    dx?: number;
    dy?: number;
    workArea: { x: number; y: number; width: number; height: number };
  }) => { x: number; y: number; width: number; height: number };
  buildRestoreFloaterWindowOptions: (opts: {
    preloadPath: string;
    initialBounds?: { x?: number; y?: number; width?: number; height?: number } | null;
  }) => Record<string, unknown>;
  AUTH_POPUP_DEFAULT_SIZE: { width: number; height: number };
  AUTH_POPUP_HEADER_HEIGHT: number;
  isFirebaseAuthHandlerUrl: (rawUrl: string) => boolean;
  isPaymentPopupUrl: (rawUrl: string) => boolean;
  resolveAuthPopupBrandSubtitle: (rawUrl: string) => string;
  resolveAuthPopupTitle: (rawUrl: string) => string;
  buildAuthPopupBounds: (opts?: {
    parentBounds?: { x?: number; y?: number; width?: number; height?: number } | null;
    workArea?: { x: number; y: number; width: number; height: number };
    defaultSize?: { width?: number; height?: number };
  }) => { x: number; y: number; width: number; height: number };
  buildAuthPopupWindowOptions: (opts?: {
    parent?: unknown;
    parentBounds?: { x?: number; y?: number; width?: number; height?: number } | null;
    workArea?: { x: number; y: number; width: number; height: number };
    platform?: string;
    iconPath?: string;
    initialUrl?: string;
  }) => Record<string, unknown>;
  buildAuthPopupCustomCss: (opts?: { url?: string; platform?: string }) => string;
};

describe("electron desktop shortcuts and stealth toggle policy", () => {
  it("registers all required global shortcuts including Alt+L/V/A/R/X/M/H, Ctrl+/, and opacity aliases", () => {
    const map = new Map<string, string>(shortcuts.GLOBAL_SHORTCUT_BINDINGS);
    expect(map.get("Alt+L")).toBe("toggle-listen");
    expect(map.get("Alt+V")).toBe("toggle-mic");
    expect(map.get("Alt+A")).toBe("ask-last-30s");
    expect(map.get("Alt+R")).toBe("read-screen");
    expect(map.get("Alt+X")).toBe("clear-input");
    expect(map.get("Alt+M")).toBe("toggle-menu");
    expect(map.get("Alt+H")).toBe("toggle-window");
    expect(map.get("CommandOrControl+/")).toBe("toggle-window");
    expect(map.get("CommandOrControl+numdiv")).toBe("toggle-window");
    expect(map.get("CommandOrControl+Return")).toBe("send-prompt");
    expect(map.get("CommandOrControl+Shift+Return")).toBe("analyze-screen");
    expect(map.get("CommandOrControl+Alt+Return")).toBe("chat-mode");
    expect(map.get("CommandOrControl+Shift+S")).toBe("capture-screen");
    expect(map.get("CommandOrControl+Delete")).toBe("delete-last-screenshot");
    expect(map.get("CommandOrControl+Q")).toBe("quit-app");
    expect(map.get("CommandOrControl+Shift+R")).toBe("relaunch-app");
    expect(map.get("CommandOrControl+Plus")).toBe("opacity-increase");
    expect(map.get("CommandOrControl+Shift+=")).toBe("opacity-increase");
    expect(map.get("CommandOrControl+=")).toBe("opacity-increase");
    expect(map.get("CommandOrControl+numadd")).toBe("opacity-increase");
    expect(map.get("CommandOrControl+-")).toBe("opacity-decrease");
    expect(map.get("CommandOrControl+numsub")).toBe("opacity-decrease");
  });

  it("resolves focused Alt+* and Ctrl/Cmd+* shortcuts accurately by key and code", () => {
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", alt: true, key: "l", code: "KeyL" })).toBe("toggle-listen");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", alt: true, key: "v", code: "KeyV" })).toBe("toggle-mic");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", alt: true, key: "a", code: "KeyA" })).toBe("ask-last-30s");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", alt: true, key: "r", code: "KeyR" })).toBe("read-screen");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", alt: true, key: "x", code: "KeyX" })).toBe("clear-input");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", alt: true, key: "m", code: "KeyM" })).toBe("toggle-menu");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", alt: true, key: "h", code: "KeyH" })).toBe("toggle-window");

    // AltGr (control + alt) on letter keys should not trigger Alt+* actions
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, alt: true, key: "l", code: "KeyL" })).toBeNull();

    // Ctrl+/ variants
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, key: "/", code: "Slash" })).toBe("toggle-window");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", meta: true, key: "/", code: "NumpadDivide" })).toBe("toggle-window");

    // Enter variants
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, key: "Enter", code: "NumpadEnter" })).toBe("send-prompt");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, shift: true, key: "Enter", code: "Enter" })).toBe("analyze-screen");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, alt: true, key: "Enter", code: "Enter" })).toBe("chat-mode");

    // Capture, Delete, Quit, Relaunch, Move
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, shift: true, key: "S", code: "KeyS" })).toBe("capture-screen");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, key: "Delete", code: "Delete" })).toBe("delete-last-screenshot");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, key: "q", code: "KeyQ" })).toBe("quit-app");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, shift: true, key: "R", code: "KeyR" })).toBe("relaunch-app");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, shift: true, key: "ArrowUp", code: "ArrowUp" })).toBe("move-window-up");
    expect(shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, shift: true, key: "ArrowRight", code: "ArrowRight" })).toBe("move-window-right");
  });

  it("handles opacity shortcuts only on active workspace routes and supports Shift+=, =, +, and Numpad", () => {
    expect(
      shortcuts.resolveBeforeInputShortcut(
        { type: "keyDown", control: true, shift: true, key: "+", code: "Equal" },
        { workspaceOpacityEligible: false }
      )
    ).toBeNull();

    for (const input of [
      { type: "keyDown", control: true, shift: true, key: "+", code: "Equal" },
      { type: "keyDown", control: true, key: "=", code: "Equal" },
      { type: "keyDown", control: true, key: "+", code: "NumpadAdd" }
    ]) {
      expect(shortcuts.resolveBeforeInputShortcut(input, { workspaceOpacityEligible: true })).toBe("opacity-increase");
    }

    for (const input of [
      { type: "keyDown", control: true, key: "-", code: "Minus" },
      { type: "keyDown", control: true, key: "-", code: "NumpadSubtract" }
    ]) {
      expect(shortcuts.resolveBeforeInputShortcut(input, { workspaceOpacityEligible: true })).toBe("opacity-decrease");
    }
  });

  it("blocks auto-repeat on toggle actions while allowing continuous repeat on move and opacity", () => {
    expect(
      shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, key: "/", code: "Slash", isAutoRepeat: true })
    ).toBeNull();
    expect(
      shortcuts.resolveBeforeInputShortcut({ type: "keyDown", alt: true, key: "l", code: "KeyL", isAutoRepeat: true })
    ).toBeNull();
    expect(
      shortcuts.resolveBeforeInputShortcut({ type: "keyDown", control: true, shift: true, key: "ArrowLeft", code: "ArrowLeft", isAutoRepeat: true })
    ).toBe("move-window-left");
    expect(
      shortcuts.resolveBeforeInputShortcut(
        { type: "keyDown", control: true, key: "-", code: "Minus", isAutoRepeat: true },
        { workspaceOpacityEligible: true }
      )
    ).toBe("opacity-decrease");
  });

  it("deduplicates double globalShortcut + before-input-event dispatches safely", () => {
    expect(shortcuts.shouldSkipShortcutDispatch({ action: "toggle-window", at: 1000 }, "toggle-window", 1120)).toBe(true);
    expect(shortcuts.shouldSkipShortcutDispatch({ action: "toggle-window", at: 1000 }, "toggle-window", 1250)).toBe(false);
    expect(shortcuts.shouldSkipShortcutDispatch({ action: "move-window-up", at: 1000 }, "move-window-up", 1025)).toBe(true);
    expect(shortcuts.shouldSkipShortcutDispatch({ action: "move-window-up", at: 1000 }, "move-window-up", 1060)).toBe(false);
  });

  it("plans non-minimizing, non-focus-stealing stealth hide and show-inactive transitions", () => {
    const hidePlan = shortcuts.getStealthTogglePlan({
      isHidden: false,
      targetOpacity: 0.8,
      userAlwaysOnTop: true,
      userContentProtection: true
    });
    expect(hidePlan).toEqual({
      nextHidden: true,
      mode: "hide",
      shouldMinimize: false,
      shouldFocus: false,
      skipTaskbar: true,
      ignoreMouseEvents: true,
      opacity: 0
    });

    const showPlan = shortcuts.getStealthTogglePlan({
      isHidden: true,
      isMinimized: false,
      targetOpacity: 0.8,
      userAlwaysOnTop: true,
      userContentProtection: true
    });
    expect(showPlan).toEqual({
      nextHidden: false,
      mode: "show-inactive",
      shouldMinimize: false,
      shouldRestoreIfMinimizedExternally: false,
      shouldFocus: false,
      skipTaskbar: true,
      ignoreMouseEvents: false,
      opacity: 0.8,
      alwaysOnTop: true,
      alwaysOnTopLevel: "screen-saver",
      contentProtection: true
    });
  });

  it("clamps moved window bounds inside the display workArea", () => {
    const bounds = { x: 10, y: 10, width: 900, height: 550 };
    const workArea = { x: 0, y: 0, width: 1440, height: 900 };
    expect(shortcuts.computeMovedBounds(bounds, workArea, "move-window-left", 24)).toEqual({ x: 0, y: 10 });
    expect(shortcuts.computeMovedBounds(bounds, workArea, "move-window-up", 24)).toEqual({ x: 10, y: 0 });
    expect(shortcuts.computeMovedBounds({ x: 530, y: 340, width: 900, height: 550 }, workArea, "move-window-right", 24)).toEqual({
      x: 540,
      y: 340
    });
  });

  it("plans initial visible show-inactive reveal without focus stealing or zero pre-show opacity", () => {
    const plan = shortcuts.getInitialRevealPlan({
      targetOpacity: 1,
      userAlwaysOnTop: true,
      userContentProtection: true
    });
    expect(plan).toEqual({
      nextHidden: false,
      mode: "show-inactive",
      shouldFocus: false,
      skipTaskbar: true,
      ignoreMouseEvents: false,
      preShowOpacity: 1,
      opacity: 1,
      alwaysOnTop: true,
      alwaysOnTopLevel: "screen-saver",
      contentProtection: true,
      enforceTopmostAfterShow: true
    });

    const clampedPlan = shortcuts.getInitialRevealPlan({
      targetOpacity: 0,
      userAlwaysOnTop: false,
      userContentProtection: false
    });
    expect(clampedPlan.mode).toBe("show-inactive");
    expect(clampedPlan.shouldFocus).toBe(false);
    expect(clampedPlan.skipTaskbar).toBe(true);
    expect(clampedPlan.preShowOpacity).toBeGreaterThanOrEqual(0.35);
    expect(clampedPlan.opacity).toBeGreaterThanOrEqual(0.35);
    expect(clampedPlan.enforceTopmostAfterShow).toBe(false);
  });

  it("builds taskbar-hidden BrowserWindow options without an unshown parent window that blocks showInactive", () => {
    const initialBounds = shortcuts.buildInitialStealthWindowBounds(
      { x: 0, y: 0, width: 1440, height: 900 },
      { width: 900, height: 550 }
    );
    expect(initialBounds).toEqual({ x: 270, y: 175, width: 900, height: 550 });

    const winOpts = shortcuts.buildStealthBrowserWindowOptions({
      platform: "win32",
      preloadPath: "preload.js",
      iconPath: "icon.png",
      initialBounds
    });
    expect(winOpts).toMatchObject({
      show: false,
      skipTaskbar: true,
      frame: false,
      minimizable: false,
      maximizable: false,
      autoHideMenuBar: true,
      alwaysOnTop: true,
      backgroundColor: "#0b1120",
      x: 270,
      y: 175,
      width: 900,
      height: 550
    });
    expect(winOpts.parent).toBeUndefined();

    const macOpts = shortcuts.buildStealthBrowserWindowOptions({
      platform: "darwin",
      preloadPath: "preload.js",
      iconPath: "icon.png",
      initialBounds
    });
    expect(macOpts.parent).toBeUndefined();
    expect(macOpts.skipTaskbar).toBe(true);
    expect(macOpts.show).toBe(false);
  });

  it("parses Win32 native HWND buffers and builds safe WS_EX_TOOLWINDOW + HWND_TOPMOST scripts", () => {
    const buf64 = Buffer.alloc(8);
    buf64.writeBigUInt64LE(0x1234abcd56n, 0);
    expect(shortcuts.parseNativeWindowHandle(buf64)).toBe(0x1234abcd56n.toString());

    const buf32 = Buffer.alloc(4);
    buf32.writeUInt32LE(0x0045012a, 0);
    expect(shortcuts.parseNativeWindowHandle(buf32)).toBe(String(0x0045012a));

    expect(shortcuts.parseNativeWindowHandle(Buffer.alloc(8))).toBeNull();

    const preShowScript = shortcuts.buildWin32ToolWindowScript("4522282", {
      alwaysOnTop: true,
      ensureVisible: false
    });
    expect(preShowScript).toContain("WS_EX_TOOLWINDOW");
    expect(preShowScript).toContain("WS_EX_APPWINDOW");
    expect(preShowScript).toContain("new IntPtr(-1)");
    expect(preShowScript).not.toContain("0x0040");
    expect(preShowScript).toContain("ApplyToolWindow('4522282')");

    const visibleScript = shortcuts.buildWin32ToolWindowScript("4522282", {
      alwaysOnTop: true,
      ensureVisible: true
    });
    expect(visibleScript).toContain("new IntPtr(-1)");
    expect(visibleScript).toContain("0x0040");

    expect(shortcuts.buildWin32ToolWindowScript("0")).toBeNull();
    expect(shortcuts.buildWin32ToolWindowScript("123; Start-Process calc")).toBeNull();
  });

  it("computes square Electron workspace window bounds centered and clamped inside workArea", () => {
    const workArea = { x: 0, y: 0, width: 1440, height: 900 };
    const square = shortcuts.computeSquareWorkspaceBounds(
      { x: 200, y: 150, width: 900, height: 550 },
      workArea
    );
    expect(square.width).toBe(shortcuts.SQUARE_WORKSPACE_WINDOW_SIZE);
    expect(square.height).toBe(shortcuts.SQUARE_WORKSPACE_WINDOW_SIZE);
    expect(square.width).toBe(square.height);
    expect(square.x).toBeGreaterThanOrEqual(0);
    expect(square.y).toBeGreaterThanOrEqual(0);

    const smallScreen = { x: 0, y: 0, width: 460, height: 500 };
    const clampedSquare = shortcuts.computeSquareWorkspaceBounds(
      { x: 0, y: 0, width: 900, height: 550 },
      smallScreen
    );
    expect(clampedSquare.width).toBe(436);
    expect(clampedSquare.height).toBe(436);

    const restored = shortcuts.clampWindowBoundsToWorkArea(
      { x: 1300, y: 700, width: 900, height: 550 },
      workArea
    );
    expect(restored).toEqual({ x: 540, y: 350, width: 900, height: 550 });
  });

  it("positions, clamps dragged bounds, and builds stealth options for the hidden-mode restore floater", () => {
    const workArea = { x: 0, y: 0, width: 1440, height: 900 };
    const defaultBounds = shortcuts.buildDefaultRestoreFloaterBounds(
      { x: 200, y: 120, width: 520, height: 520 },
      workArea
    );
    expect(defaultBounds.width).toBe(shortcuts.RESTORE_FLOATER_SIZE.width);
    expect(defaultBounds.height).toBe(shortcuts.RESTORE_FLOATER_SIZE.height);
    expect(defaultBounds.x).toBe(200 + 520 - shortcuts.RESTORE_FLOATER_SIZE.width - 14);
    expect(defaultBounds.y).toBe(132);

    const draggedRight = shortcuts.computeDraggedFloaterBounds({
      startBounds: defaultBounds,
      dx: 2000,
      dy: -500,
      workArea
    });
    expect(draggedRight).toEqual({
      x: 1440 - shortcuts.RESTORE_FLOATER_SIZE.width,
      y: 0,
      width: shortcuts.RESTORE_FLOATER_SIZE.width,
      height: shortcuts.RESTORE_FLOATER_SIZE.height
    });

    const floaterOpts = shortcuts.buildRestoreFloaterWindowOptions({
      preloadPath: "restore-floater-preload.js",
      initialBounds: defaultBounds
    });
    expect(floaterOpts).toMatchObject({
      width: 36,
      height: 36,
      minWidth: 36,
      minHeight: 36,
      maxWidth: 36,
      maxHeight: 36,
      useContentSize: true,
      show: false,
      skipTaskbar: true,
      transparent: true,
      frame: false,
      thickFrame: false,
      roundedCorners: false,
      alwaysOnTop: true,
      focusable: false,
      minimizable: false,
      maximizable: false,
      resizable: false,
      x: defaultBounds.x,
      y: defaultBounds.y,
      webPreferences: {
        preload: "restore-floater-preload.js",
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true
      }
    });
  });

  it("builds branded Quick Round AI auth popup options without the Electron logo and styles auth-handler transitions", () => {
    const workArea = { x: 0, y: 0, width: 1440, height: 900 };
    const parentBounds = { x: 270, y: 175, width: 900, height: 550 };
    const fakeParent = { id: "main-win" };

    expect(shortcuts.isFirebaseAuthHandlerUrl("https://quickround-ai.firebaseapp.com/__/auth/handler?apiKey=123")).toBe(true);
    expect(shortcuts.isFirebaseAuthHandlerUrl("https://accounts.google.com/o/oauth2/v2/auth")).toBe(false);
    expect(shortcuts.isFirebaseAuthHandlerUrl("http://quickround-ai.firebaseapp.com/__/auth/handler")).toBe(false);
    expect(shortcuts.isPaymentPopupUrl("https://checkout.razorpay.com/v1/checkout.js")).toBe(true);

    expect(shortcuts.resolveAuthPopupTitle("https://accounts.google.com/v3/signin")).toBe("Quick Round AI — Google Sign-In");
    expect(shortcuts.resolveAuthPopupTitle("https://checkout.razorpay.com/v1/checkout")).toBe("Quick Round AI — Secure Checkout");

    const winPopup = shortcuts.buildAuthPopupWindowOptions({
      parent: fakeParent,
      parentBounds,
      workArea,
      platform: "win32",
      iconPath: "/app/public/window-icon.png",
      initialUrl: "https://quickround-ai.firebaseapp.com/__/auth/handler"
    });
    expect(winPopup).toMatchObject({
      parent: fakeParent,
      title: "Quick Round AI — Google Sign-In",
      icon: "/app/public/window-icon.png",
      width: 520,
      height: 700,
      skipTaskbar: true,
      backgroundColor: "#0e1016",
      autoHideMenuBar: true,
      minimizable: false,
      maximizable: false,
      titleBarStyle: "hidden",
      titleBarOverlay: {
        color: "#0e1016",
        symbolColor: "#cbd5e1",
        height: 34
      },
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        webSecurity: true
      }
    });

    const macPopup = shortcuts.buildAuthPopupWindowOptions({
      parent: fakeParent,
      parentBounds,
      workArea: { x: 0, y: 0, width: 500, height: 600 },
      platform: "darwin",
      iconPath: "/app/public/window-icon.png",
      initialUrl: "https://accounts.google.com/"
    });
    expect(macPopup.titleBarStyle).toBe("hiddenInset");
    expect(macPopup.titleBarOverlay).toBeUndefined();
    expect(Number(macPopup.width)).toBeLessThanOrEqual(484);
    expect(Number(macPopup.height)).toBeLessThanOrEqual(576);

    const handlerCss = shortcuts.buildAuthPopupCustomCss({
      url: "https://quickround-ai.firebaseapp.com/__/auth/handler",
      platform: "win32"
    });
    expect(handlerCss).toContain("Quick Round AI  ·  Google Sign-In");
    expect(handlerCss).toContain("-webkit-app-region: drag");
    expect(handlerCss).toContain("Connecting securely with Google...");
    expect(handlerCss).toContain("#7c3aed");

    const googleCss = shortcuts.buildAuthPopupCustomCss({
      url: "https://accounts.google.com/v3/signin",
      platform: "win32"
    });
    expect(googleCss).toContain("Quick Round AI  ·  Google Sign-In");
    expect(googleCss).toContain("padding-top: 34px");
    expect(googleCss).not.toContain("Connecting securely with Google...");
  });
});

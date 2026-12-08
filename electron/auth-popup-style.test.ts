import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const shortcuts = require("./electron-shortcuts.js");

test("auth popup options remove default Electron icon and apply hidden dark titlebar overlay", () => {
  const winOpts = shortcuts.buildAuthPopupWindowOptions({
    parent: { id: "main" },
    parentBounds: { x: 100, y: 80, width: 900, height: 550 },
    workArea: { x: 0, y: 0, width: 1440, height: 900 },
    platform: "win32",
    iconPath: "/app/public/window-icon.png",
    initialUrl: "https://accounts.google.com/o/oauth2/v2/auth"
  });

  assert.equal(winOpts.icon, "/app/public/window-icon.png");
  assert.equal(winOpts.title, "Quick Round AI — Google Sign-In");
  assert.equal(winOpts.titleBarStyle, "hidden");
  assert.deepEqual(winOpts.titleBarOverlay, {
    color: "#0e1016",
    symbolColor: "#cbd5e1",
    height: 34
  });
  assert.equal(winOpts.backgroundColor, "#0e1016");
  assert.equal(winOpts.skipTaskbar, true);
  assert.equal(winOpts.autoHideMenuBar, true);
});

test("auth popup CSS matches Quick Round AI dark violet chrome without blocking accounts.google.com body", () => {
  const googleCss = shortcuts.buildAuthPopupCustomCss({
    url: "https://accounts.google.com/v3/signin",
    platform: "win32"
  });
  assert.match(googleCss, /Quick Round AI\s+·\s+Google Sign-In/);
  assert.match(googleCss, /-webkit-app-region: drag/);
  assert.doesNotMatch(googleCss, /Connecting securely with Google/);

  const firebaseHandlerCss = shortcuts.buildAuthPopupCustomCss({
    url: "https://demo-app.firebaseapp.com/__/auth/handler",
    platform: "darwin"
  });
  assert.match(firebaseHandlerCss, /Connecting securely with Google/);
  assert.match(firebaseHandlerCss, /padding: 0 18px 0 88px/);
});

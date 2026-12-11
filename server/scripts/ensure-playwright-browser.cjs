#!/usr/bin/env node
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

function hasChromiumBinaryInRoot(rootDir) {
  if (!rootDir || !fs.existsSync(rootDir)) return false;
  try {
    const entries = fs.readdirSync(rootDir);
    for (const entry of entries) {
      if (entry.startsWith("chromium_headless_shell-")) {
        const candidates = [
          path.join(rootDir, entry, "chrome-headless-shell-linux64", "chrome-headless-shell"),
          path.join(rootDir, entry, "chrome-headless-shell-linux", "chrome-headless-shell")
        ];
        if (candidates.some((c) => fs.existsSync(c))) return true;
      }
      if (entry.startsWith("chromium-")) {
        const candidates = [
          path.join(rootDir, entry, "chrome-linux64", "chrome"),
          path.join(rootDir, entry, "chrome-linux", "chrome")
        ];
        if (candidates.some((c) => fs.existsSync(c))) return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

function main() {
  if (process.env.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD === "1") {
    return;
  }

  const isCloudBuild =
    process.env.RENDER === "true" ||
    Boolean(process.env.RAILWAY_ENVIRONMENT) ||
    Boolean(process.env.FLY_APP_NAME) ||
    process.env.PLAYWRIGHT_AUTO_INSTALL === "true";

  if (!isCloudBuild) {
    return;
  }

  const serverRoot = path.resolve(__dirname, "..");
  const targetBrowsersPath =
    (process.env.PLAYWRIGHT_BROWSERS_PATH || "").trim() ||
    path.join(serverRoot, ".playwright-browsers");

  const alreadyInstalled = [
    targetBrowsersPath,
    path.join(os.homedir(), ".cache", "ms-playwright"),
    "/opt/render/.cache/ms-playwright",
    "/ms-playwright"
  ].some(hasChromiumBinaryInRoot) ||
    ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"].some((p) =>
      fs.existsSync(p)
    );

  if (alreadyInstalled) {
    console.log("[playwright] Chromium browser already available.");
    return;
  }

  console.log(`[playwright] Installing Chromium for cloud Browser Bridge into ${targetBrowsersPath}...`);
  fs.mkdirSync(targetBrowsersPath, { recursive: true });

  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  try {
    execFileSync(npxCmd, ["playwright", "install", "chromium"], {
      cwd: serverRoot,
      stdio: "inherit",
      env: {
        ...process.env,
        PLAYWRIGHT_BROWSERS_PATH: targetBrowsersPath
      }
    });
    console.log("[playwright] Chromium install complete.");
  } catch (err) {
    console.warn(
      "[playwright] Warning: automatic Chromium install failed:",
      err instanceof Error ? err.message : String(err)
    );
  }
}

main();

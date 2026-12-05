const http = require("http");
const path = require("path");
const { spawn } = require("child_process");
const fs = require("fs");

const ROOT_DIR = path.resolve(__dirname, "..");

require("dotenv").config({ path: path.join(ROOT_DIR, ".env") });

const configuredPort = Number(
  process.env.APP_PORT || (process.env.PORT !== "8080" ? process.env.PORT : 3000)
);
const port = Number.isInteger(configuredPort) && configuredPort > 0 ? configuredPort : 3000;
const healthUrl = `http://127.0.0.1:${port}/api/health`;
const tsxCli = path.join(ROOT_DIR, "node_modules", "tsx", "dist", "cli.mjs");

let serverProcess = null;
let electronProcess = null;
let ownsServer = false;
let shuttingDown = false;
let requestedExitCode = 0;
let startupError = null;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function serverIsReady() {
  return new Promise((resolve) => {
    const request = http.get(healthUrl, (response) => {
      response.resume();
      // The health route returns 503 when optional services such as MongoDB are offline.
      resolve(response.statusCode === 200 || response.statusCode === 503);
    });
    request.setTimeout(1500, () => request.destroy());
    request.on("error", () => resolve(false));
  });
}

async function stopServer() {
  if (ownsServer && serverProcess && serverProcess.exitCode === null) {
    serverProcess.kill();
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 2500);
      timer.unref();
      serverProcess.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}

function requestShutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  requestedExitCode = signal === "SIGINT" ? 130 : 0;
  if (electronProcess && electronProcess.exitCode === null) {
    electronProcess.kill();
  }
  void stopServer();
}

process.once("SIGINT", () => requestShutdown("SIGINT"));
process.once("SIGTERM", () => requestShutdown("SIGTERM"));

function waitForServerExit() {
  if (!serverProcess || serverProcess.exitCode !== null) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    serverProcess.once("exit", (code, signal) => {
      if (!shuttingDown && (signal || (code && code !== 0))) {
        requestedExitCode = code || 1;
      }
      resolve();
    });
  });
}

function isHeadlessWebOnlyEnv() {
  if (process.env.QR_NO_ELECTRON === "1") return true;
  if (process.platform === "linux" && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    return true;
  }
  return false;
}

async function waitForServer() {
  const deadline = Date.now() + 90000;
  while (!shuttingDown && Date.now() < deadline) {
    if (startupError) throw startupError;
    if (serverProcess.exitCode !== null) {
      throw new Error(`Development server exited with code ${serverProcess.exitCode}.`);
    }
    if (await serverIsReady()) return;
    await sleep(500);
  }
  if (shuttingDown) return;
  throw new Error(`Development server did not become ready at ${healthUrl} within 90 seconds.`);
}

async function main() {
  try {
    const headlessWebOnly = isHeadlessWebOnlyEnv();
    let alreadyReady = await serverIsReady();

    // In headless mode (e.g. during rapid restarts), briefly wait in case a previous
    // server instance is finishing graceful shutdown before deciding it is externally owned.
    if (headlessWebOnly && alreadyReady) {
      for (let i = 0; i < 12 && !shuttingDown; i++) {
        await sleep(250);
        if (!(await serverIsReady())) {
          alreadyReady = false;
          break;
        }
      }
    }

    if (!alreadyReady) {
      if (!fs.existsSync(tsxCli)) {
        throw new Error("tsx is not installed. Run npm install, then try npm run dev again.");
      }

      const serverEnv = { ...process.env };
      delete serverEnv.ELECTRON_RUN_AS_NODE;
      ownsServer = true;
      console.log(`Starting development server on port ${port}...`);
      serverProcess = spawn(process.execPath, [tsxCli, "server.ts"], {
        cwd: ROOT_DIR,
        env: serverEnv,
        stdio: "inherit",
        windowsHide: true
      });
      serverProcess.on("error", (error) => {
        startupError = new Error(`Could not start the development server: ${error.message}`);
        if (electronProcess && electronProcess.exitCode === null) electronProcess.kill();
      });
      serverProcess.on("exit", (code, signal) => {
        if (!shuttingDown) {
          requestedExitCode = 1;
          startupError = new Error(
            `Development server stopped${signal ? ` (${signal})` : ` with code ${code}`}.`
          );
          if (electronProcess && electronProcess.exitCode === null) electronProcess.kill();
        }
      });

      await waitForServer();
      console.log(`Development server is ready at http://127.0.0.1:${port}.`);
    } else {
      console.log(`Using the development server already running on port ${port}.`);
    }

    if (shuttingDown) return;

    if (headlessWebOnly) {
      console.log(
        `Headless environment detected (no desktop display); keeping web server running at http://127.0.0.1:${port}.`
      );
      if (serverProcess) {
        await waitForServerExit();
      } else {
        while (!shuttingDown && (await serverIsReady())) {
          await sleep(1500);
        }
        if (!shuttingDown) {
          console.log(`External server on port ${port} stopped; taking over...`);
          return await main();
        }
      }
      return;
    }

    let electronPath = "";
    try {
      electronPath = require("electron");
    } catch {
      electronPath = "";
    }

    if (typeof electronPath !== "string" || !fs.existsSync(electronPath)) {
      if (ownsServer) {
        console.log(
          `Electron binary unavailable; keeping web server running at http://127.0.0.1:${port}.`
        );
        await waitForServerExit();
        return;
      }
      throw new Error("Electron is not installed. Run npm install, then try npm run dev again.");
    }

    const electronEnv = { ...process.env };
    delete electronEnv.ELECTRON_RUN_AS_NODE;
    console.log("Opening Quick Round AI desktop window...");
    electronEnv.QR_DEV_RUNNER = "1";
    const electronArgs =
      process.platform === "linux" || process.env.QR_DISABLE_GPU === "1"
        ? [".", "--disable-gpu", "--in-process-gpu", "--disable-gpu-sandbox"]
        : ["."];
    while (!shuttingDown) {
      electronProcess = spawn(
        electronPath,
        electronArgs,
        {
          cwd: ROOT_DIR,
          env: electronEnv,
          stdio: "inherit",
          windowsHide: false
        }
      );

      const result = await new Promise((resolve, reject) => {
        electronProcess.once("error", reject);
        electronProcess.once("exit", (code, signal) => resolve({ code, signal }));
      });

      if (shuttingDown) break;
      if (result.code === 42 && !result.signal) {
        console.log("Relaunching Quick Round AI desktop window...");
        continue;
      }
      if (result.code === 127 && !result.signal && ownsServer) {
        console.warn(
          `Desktop dependencies are missing in this environment; continuing in web-only mode at http://127.0.0.1:${port}.`
        );
        await waitForServerExit();
        break;
      }
      if (result.signal) {
        console.error(`Electron exited after signal ${result.signal}.`);
        requestedExitCode = 1;
      } else if (result.code) {
        console.error(`Electron exited with code ${result.code}.`);
        requestedExitCode = result.code;
      }
      break;
    }
  } catch (error) {
    if (!shuttingDown) {
      console.error(error instanceof Error ? error.message : String(error));
      requestedExitCode = 1;
    }
  } finally {
    shuttingDown = true;
    if (electronProcess && electronProcess.exitCode === null) electronProcess.kill();
    await stopServer();
    process.exitCode = requestedExitCode;
  }
}

main();

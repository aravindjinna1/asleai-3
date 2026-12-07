const fs = require("fs");
const path = require("path");

const MIN_ELECTRON_BINARY_BYTES = 1024 * 1024;

function readMagicHeader(filePath) {
  let fd = null;
  try {
    fd = fs.openSync(filePath, "r");
    const buf = Buffer.alloc(4);
    const bytesRead = fs.readSync(fd, buf, 0, 4, 0);
    return buf.subarray(0, bytesRead);
  } catch {
    return Buffer.alloc(0);
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
  }
}

function isValidExecutableHeader(header, platform = process.platform, filePath = "") {
  if (!Buffer.isBuffer(header) || header.length < 2) return false;
  if (platform === "win32") {
    if (filePath && !filePath.toLowerCase().endsWith(".exe")) {
      return false;
    }
    return header[0] === 0x4d && header[1] === 0x5a;
  }
  if (platform === "linux") {
    return (
      header.length >= 4 &&
      header[0] === 0x7f &&
      header[1] === 0x45 &&
      header[2] === 0x4c &&
      header[3] === 0x46
    );
  }
  if (platform === "darwin") {
    if (header.length < 4) return false;
    const magic = header.readUInt32BE(0);
    return (
      magic === 0xcffaedfe ||
      magic === 0xcefaedfe ||
      magic === 0xfeedface ||
      magic === 0xfeedfacf ||
      magic === 0xcafebabe ||
      magic === 0xbebafeca
    );
  }
  return true;
}

function validateElectronBinary(electronPath, platform = process.platform) {
  if (typeof electronPath !== "string" || !electronPath.trim()) {
    return { ok: false, reason: "Electron executable path is missing." };
  }
  const cleanPath = electronPath.trim();
  if (!fs.existsSync(cleanPath)) {
    return { ok: false, reason: `Electron binary does not exist at ${cleanPath}.` };
  }

  let stat;
  try {
    stat = fs.statSync(cleanPath);
  } catch (err) {
    return {
      ok: false,
      reason: `Cannot inspect Electron binary at ${cleanPath}: ${err?.message || err}`
    };
  }

  if (!stat.isFile() || stat.size < MIN_ELECTRON_BINARY_BYTES) {
    return {
      ok: false,
      reason: `Electron binary at ${cleanPath} is incomplete (${stat.size} bytes).`
    };
  }

  if (platform === "win32" && !cleanPath.toLowerCase().endsWith(".exe")) {
    return {
      ok: false,
      reason: `Electron binary at ${cleanPath} is not a Windows .exe executable.`
    };
  }

  const header = readMagicHeader(cleanPath);
  if (!isValidExecutableHeader(header, platform, cleanPath)) {
    return {
      ok: false,
      reason: `Electron binary at ${cleanPath} is invalid or built for a different OS.`
    };
  }

  return { ok: true, path: cleanPath };
}

function resolveFreshElectronPath(rootDir) {
  const electronPkgDir = path.join(rootDir, "node_modules", "electron");
  try {
    const resolvedModule = require.resolve("electron", { paths: [rootDir] });
    delete require.cache[resolvedModule];
    const resolved = require(resolvedModule);
    if (typeof resolved === "string" && resolved.trim()) {
      return resolved.trim();
    }
  } catch {
    // Fall back to direct path.txt lookup
  }

  const pathTxt = path.join(electronPkgDir, "path.txt");
  if (fs.existsSync(pathTxt)) {
    const rel = fs.readFileSync(pathTxt, "utf8").trim();
    if (rel) {
      return path.join(electronPkgDir, "dist", rel);
    }
  }
  return "";
}

function isRetryableElectronSpawnError(error) {
  if (!error) return false;
  const code = String(error.code || "").toUpperCase();
  const msg = String(error.message || "");
  if (code === "UNKNOWN" || code === "ENOEXEC" || code === "ENOENT" || code === "EACCES") {
    return true;
  }
  return /spawn\s+(UNKNOWN|ENOEXEC|ENOENT|EACCES)/i.test(msg);
}

function formatElectronLaunchHelp(error, electronPath, platform = process.platform) {
  const detail = error?.code || error?.message || "Unknown launch error";
  if (platform === "win32") {
    return (
      `Could not launch Quick Round AI desktop window (${detail}) at "${electronPath || "node_modules/electron/dist/electron.exe"}". ` +
      `This usually happens on Windows when electron.exe is corrupted, from another OS, or blocked by Windows Security/Antivirus. ` +
      `Run "rmdir /s /q node_modules\\electron && npm install" (or allow electron.exe in Windows Security).`
    );
  }
  return (
    `Could not launch Quick Round AI desktop window (${detail}) at "${electronPath || "node_modules/electron"}". ` +
    `Run "rm -rf node_modules/electron && npm install" and try again.`
  );
}

module.exports = {
  MIN_ELECTRON_BINARY_BYTES,
  isValidExecutableHeader,
  validateElectronBinary,
  resolveFreshElectronPath,
  isRetryableElectronSpawnError,
  formatElectronLaunchHelp
};

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import helpers from "./dev-runner-helpers.js";

const {
  MIN_ELECTRON_BINARY_BYTES,
  isValidExecutableHeader,
  validateElectronBinary,
  isRetryableElectronSpawnError,
  formatElectronLaunchHelp
} = helpers;

test("isValidExecutableHeader checks Windows PE, Linux ELF, and macOS Mach-O signatures", () => {
  assert.equal(
    isValidExecutableHeader(Buffer.from([0x4d, 0x5a, 0x90, 0x00]), "win32", "C:\\app\\electron.exe"),
    true
  );
  assert.equal(
    isValidExecutableHeader(Buffer.from([0x7f, 0x45, 0x4c, 0x46]), "win32", "C:\\app\\electron.exe"),
    false
  );
  assert.equal(
    isValidExecutableHeader(Buffer.from([0x4d, 0x5a, 0x90, 0x00]), "win32", "C:\\app\\electron"),
    false
  );
  assert.equal(
    isValidExecutableHeader(Buffer.from([0x7f, 0x45, 0x4c, 0x46]), "linux", "/app/electron"),
    true
  );
  assert.equal(
    isValidExecutableHeader(Buffer.from([0x4d, 0x5a, 0x90, 0x00]), "linux", "/app/electron"),
    false
  );
});

test("validateElectronBinary detects missing, truncated, or cross-OS binaries", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "qr-dev-runner-test-"));
  try {
    const missing = validateElectronBinary(path.join(tmpDir, "missing.exe"), "win32");
    assert.equal(missing.ok, false);

    const tinyExe = path.join(tmpDir, "tiny.exe");
    fs.writeFileSync(tinyExe, Buffer.from([0x4d, 0x5a, 0x00]));
    const tinyResult = validateElectronBinary(tinyExe, "win32");
    assert.equal(tinyResult.ok, false);

    const validWinExe = path.join(tmpDir, "electron.exe");
    const winBuf = Buffer.alloc(MIN_ELECTRON_BINARY_BYTES + 16);
    winBuf[0] = 0x4d;
    winBuf[1] = 0x5a;
    fs.writeFileSync(validWinExe, winBuf);
    assert.equal(validateElectronBinary(validWinExe, "win32").ok, true);
    assert.equal(validateElectronBinary(validWinExe, "linux").ok, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("isRetryableElectronSpawnError recognizes Windows UNKNOWN and ENOEXEC launch errors", () => {
  assert.equal(isRetryableElectronSpawnError(Object.assign(new Error("spawn UNKNOWN"), { code: "UNKNOWN" })), true);
  assert.equal(isRetryableElectronSpawnError(new Error("spawn UNKNOWN")), true);
  assert.equal(isRetryableElectronSpawnError(new Error("spawn ENOEXEC")), true);
  assert.equal(isRetryableElectronSpawnError(new Error("Something unrelated")), false);
});

test("formatElectronLaunchHelp includes actionable Windows repair guidance", () => {
  const help = formatElectronLaunchHelp({ code: "UNKNOWN" }, "C:\\app\\electron.exe", "win32");
  assert.match(help, /UNKNOWN/);
  assert.match(help, /node_modules\\electron/);
});

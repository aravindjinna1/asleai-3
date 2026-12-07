import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  findSherpaNativePackageDir,
  getSherpaPlatformPackageName,
  isMissingNativeSpeechAddonError,
  prependDirToPathEnv
} from "./speech.helpers";

test("getSherpaPlatformPackageName maps Windows, macOS, and Linux architectures cleanly", () => {
  assert.equal(getSherpaPlatformPackageName("win32", "x64"), "sherpa-onnx-win-x64");
  assert.equal(getSherpaPlatformPackageName("win32", "arm64"), "sherpa-onnx-win-arm64");
  assert.equal(getSherpaPlatformPackageName("darwin", "arm64"), "sherpa-onnx-darwin-arm64");
  assert.equal(getSherpaPlatformPackageName("linux", "x64"), "sherpa-onnx-linux-x64");
});

test("prependDirToPathEnv avoids duplicates and prepends native DLL folder first", () => {
  const updated = prependDirToPathEnv("C:\\Windows\\System32;C:\\Node", "C:\\app\\sherpa-onnx-win-x64", ";");
  assert.equal(updated, "C:\\app\\sherpa-onnx-win-x64;C:\\Windows\\System32;C:\\Node");
  assert.equal(
    prependDirToPathEnv(updated, "C:\\app\\sherpa-onnx-win-x64", ";"),
    updated
  );
});

test("findSherpaNativePackageDir locates platform-specific sherpa-onnx.node directory", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "qr-sherpa-test-"));
  try {
    const nativePkgDir = path.join(tmpDir, "node_modules", "sherpa-onnx-win-x64");
    fs.mkdirSync(nativePkgDir, { recursive: true });
    fs.writeFileSync(path.join(nativePkgDir, "sherpa-onnx.node"), "stub");

    assert.equal(findSherpaNativePackageDir([tmpDir], "win32", "x64"), nativePkgDir);
    assert.equal(findSherpaNativePackageDir([tmpDir], "darwin", "arm64"), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("isMissingNativeSpeechAddonError distinguishes missing addon errors from genuine failures", () => {
  assert.equal(
    isMissingNativeSpeechAddonError(
      new Error("Streaming Zipformer initialization failed: Could not find sherpa-onnx-node. Tried ...")
    ),
    true
  );
  assert.equal(
    isMissingNativeSpeechAddonError(new Error("Cannot find module 'sherpa-onnx-win-x64'")),
    true
  );
  assert.equal(
    isMissingNativeSpeechAddonError(new Error("HTTP 503 downloading encoder.onnx")),
    false
  );
});

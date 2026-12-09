import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  buildHuggingFaceCandidateUrls,
  findOnnxRuntimeNodeWinBinDir,
  findSherpaNativePackageDir,
  float32ToInt16PcmBuffer,
  getLegacyTmpSpeechCacheDir,
  getSherpaPlatformPackageName,
  isMissingNativeSpeechAddonError,
  isNativeBindingLoadError,
  isRetryableHttpStatus,
  isRetryableSpeechFetchError,
  migrateLegacySpeechCacheIfNeeded,
  prependDirToPathEnv,
  resilientFetchWithMirrors,
  resolvePersistentSpeechCacheDir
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

test("findOnnxRuntimeNodeWinBinDir locates Windows onnxruntime_binding.node directory", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "qr-ort-test-"));
  try {
    const binDir = path.join(tmpDir, "node_modules", "onnxruntime-node", "bin", "napi-v6", "win32", "x64");
    fs.mkdirSync(binDir, { recursive: true });
    fs.writeFileSync(path.join(binDir, "onnxruntime_binding.node"), "stub");

    assert.equal(findOnnxRuntimeNodeWinBinDir([tmpDir], "win32", "x64"), binDir);
    assert.equal(findOnnxRuntimeNodeWinBinDir([tmpDir], "linux", "x64"), null);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("isNativeBindingLoadError detects Windows %1 and DLL load failures", () => {
  assert.equal(
    isNativeBindingLoadError(
      new Error("The operating system cannot run %1.\n\\\\?\\C:\\app\\onnxruntime_binding.node")
    ),
    true
  );
  assert.equal(isNativeBindingLoadError(new Error("ERR_DLOPEN_FAILED")), true);
  assert.equal(isNativeBindingLoadError(new Error("Network timeout")), false);
});

test("resolvePersistentSpeechCacheDir prioritizes explicit env, OS cache, cwd data, then tmp", () => {
  const custom = resolvePersistentSpeechCacheDir({
    env: { AI_BRIDGE_SPEECH_CACHE_DIR: "/custom/speech-cache" },
    platform: "linux",
    homedir: "/home/dev",
    cwd: "/srv/app",
    tmpdir: "/tmp",
    probeWritability: false
  });
  assert.equal(custom, path.resolve("/custom/speech-cache"));

  const linuxDir = resolvePersistentSpeechCacheDir({
    env: {},
    platform: "linux",
    homedir: "/home/dev",
    cwd: "/srv/app",
    tmpdir: "/tmp",
    probeWritability: false
  });
  assert.equal(linuxDir, path.join("/home/dev", ".cache", "ai-bridge-speech"));

  const winDir = resolvePersistentSpeechCacheDir({
    env: { LOCALAPPDATA: "C:\\Users\\Test\\AppData\\Local" },
    platform: "win32",
    homedir: "C:\\Users\\Test",
    cwd: "C:\\app",
    tmpdir: "C:\\Temp",
    probeWritability: false
  });
  assert.equal(winDir, path.join("C:\\Users\\Test\\AppData\\Local", "AI-Bridge", "speech-models"));

  const macDir = resolvePersistentSpeechCacheDir({
    env: {},
    platform: "darwin",
    homedir: "/Users/dev",
    cwd: "/app",
    tmpdir: "/tmp",
    probeWritability: false
  });
  assert.equal(macDir, path.join("/Users/dev", "Library", "Caches", "ai-bridge-speech"));

  const containerRootFallback = resolvePersistentSpeechCacheDir({
    env: {},
    platform: "linux",
    homedir: "/",
    cwd: "/srv/app",
    tmpdir: "/tmp",
    probeWritability: false
  });
  assert.equal(containerRootFallback, path.join("/srv/app", "data", "speech-models"));
  assert.equal(getLegacyTmpSpeechCacheDir("/tmp"), path.join("/tmp", "ai-bridge-speech"));
});

test("migrateLegacySpeechCacheIfNeeded copies legacy /tmp models once without overwriting existing models", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "qr-speech-migrate-"));
  try {
    const legacy = path.join(root, "legacy");
    const target = path.join(root, "persistent");
    fs.mkdirSync(path.join(legacy, "transformers", "moonshine"), { recursive: true });
    fs.writeFileSync(path.join(legacy, "transformers", "moonshine", "config.json"), "{}");

    const migrated = migrateLegacySpeechCacheIfNeeded(target, legacy);
    assert.equal(migrated, true);
    assert.equal(
      fs.existsSync(path.join(target, "transformers", "moonshine", "config.json")),
      true
    );
    assert.equal(migrateLegacySpeechCacheIfNeeded(target, legacy), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("buildHuggingFaceCandidateUrls adds custom mirror and hf-mirror.com while leaving external URLs alone", () => {
  const urls = buildHuggingFaceCandidateUrls(
    "https://huggingface.co/onnx-community/moonshine-base-ONNX/resolve/main/config.json",
    { env: {} }
  );
  assert.deepEqual(urls, [
    "https://huggingface.co/onnx-community/moonshine-base-ONNX/resolve/main/config.json",
    "https://hf-mirror.com/onnx-community/moonshine-base-ONNX/resolve/main/config.json"
  ]);

  const withCustom = buildHuggingFaceCandidateUrls(
    "https://huggingface.co/model/resolve/main/model.onnx",
    { env: { AI_BRIDGE_HF_MIRROR: "https://mirror.internal.example/" }, preferMirrorFirst: true }
  );
  assert.deepEqual(withCustom, [
    "https://mirror.internal.example/model/resolve/main/model.onnx",
    "https://hf-mirror.com/model/resolve/main/model.onnx",
    "https://huggingface.co/model/resolve/main/model.onnx"
  ]);

  const nonHf = buildHuggingFaceCandidateUrls("https://example.com/audio.wav", { env: {} });
  assert.deepEqual(nonHf, ["https://example.com/audio.wav"]);
});

test("isRetryableHttpStatus and isRetryableSpeechFetchError classify transient network failures", () => {
  assert.equal(isRetryableHttpStatus(404), false);
  assert.equal(isRetryableHttpStatus(401), false);
  assert.equal(isRetryableHttpStatus(429), true);
  assert.equal(isRetryableHttpStatus(503), true);

  assert.equal(isRetryableSpeechFetchError(new TypeError("fetch failed")), true);
  assert.equal(isRetryableSpeechFetchError(Object.assign(new Error("reset"), { code: "ECONNRESET" })), true);
  assert.equal(
    isRetryableSpeechFetchError(new DOMException("The operation was aborted", "AbortError")),
    false
  );
});

test("resilientFetchWithMirrors passes 404 directly, retries transient errors, and fails over to hf-mirror", async () => {
  const sleepCalls: number[] = [];
  const sleepFn = async (ms: number) => {
    sleepCalls.push(ms);
  };

  // 1) 404 is returned immediately without hitting mirror or retrying
  const notFoundVisited: string[] = [];
  const res404 = await resilientFetchWithMirrors(
    "https://huggingface.co/onnx-community/moonshine-base-ONNX/resolve/main/quantize_config.json",
    undefined,
    {
      fetchFn: (async (input) => {
        notFoundVisited.push(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
        return new Response("Not Found", { status: 404 });
      }) as typeof fetch,
      sleepFn,
      baseDelayMs: 5,
      maxRetriesPerHost: 2,
      env: {}
    }
  );
  assert.equal(res404.status, 404);
  assert.equal(notFoundVisited.length, 1);

  // 2) Persistent "fetch failed" on huggingface.co fails over to hf-mirror.com
  const failoverVisited: string[] = [];
  let usedMirrorUrl = "";
  const resMirror = await resilientFetchWithMirrors(
    "https://huggingface.co/onnx-community/moonshine-base-ONNX/resolve/main/config.json",
    undefined,
    {
      fetchFn: (async (input) => {
        const u = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
        failoverVisited.push(u);
        if (u.startsWith("https://huggingface.co")) {
          throw new TypeError("fetch failed");
        }
        return new Response('{"ok":true}', { status: 200 });
      }) as typeof fetch,
      sleepFn,
      baseDelayMs: 5,
      maxRetriesPerHost: 1,
      env: {},
      onMirrorUsed: (m) => {
        usedMirrorUrl = m;
      }
    }
  );
  assert.equal(resMirror.status, 200);
  assert.equal(usedMirrorUrl, "https://hf-mirror.com/onnx-community/moonshine-base-ONNX/resolve/main/config.json");
  assert.deepEqual(failoverVisited, [
    "https://huggingface.co/onnx-community/moonshine-base-ONNX/resolve/main/config.json",
    "https://huggingface.co/onnx-community/moonshine-base-ONNX/resolve/main/config.json",
    "https://hf-mirror.com/onnx-community/moonshine-base-ONNX/resolve/main/config.json"
  ]);
  assert.ok(sleepCalls.length >= 1);
});

test("float32ToInt16PcmBuffer converts normalized samples accurately", () => {
  const buf = float32ToInt16PcmBuffer(new Float32Array([-1, 0, 0.5, 1.5]));
  assert.equal(buf.length, 8);
  assert.equal(buf.readInt16LE(0), -32767);
  assert.equal(buf.readInt16LE(2), 0);
  assert.equal(buf.readInt16LE(4), 16384);
  assert.equal(buf.readInt16LE(6), 32767);
});

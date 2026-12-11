import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  BridgeGateError,
  findContainerChromiumCandidates,
  findContainerChromiumExecutable,
  getBrowserBridgeFailureMessage,
  getPlaywrightBrowserSearchRoots,
  getServerFallbackGeminiKey
} from "../server/services/ai-providers.service";
import { resolveSpeechNumThreads } from "../server/services/speech.helpers";

describe("cloud Browser Bridge and Render speech resilience", () => {
  const tempDirs: string[] = [];
  const originalGeminiKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    process.env.GEMINI_API_KEY = originalGeminiKey;
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("clamps Sherpa-ONNX numThreads to cgroup and Render 1-CPU limits", () => {
    expect(
      resolveSpeechNumThreads({
        cgroupV2CpuMax: "100000 100000",
        availableParallelism: 8
      })
    ).toBe(1);

    expect(
      resolveSpeechNumThreads({
        cgroupV2CpuMax: "200000 100000",
        availableParallelism: 8
      })
    ).toBe(2);

    expect(
      resolveSpeechNumThreads({
        cgroupV2CpuMax: null,
        cgroupV1QuotaUs: "100000",
        cgroupV1PeriodUs: "100000",
        availableParallelism: 8
      })
    ).toBe(1);

    expect(
      resolveSpeechNumThreads({
        cgroupV2CpuMax: null,
        cgroupV1QuotaUs: null,
        cgroupV1PeriodUs: null,
        env: { RENDER: "true" },
        availableParallelism: 1
      })
    ).toBe(1);

    expect(
      resolveSpeechNumThreads({
        cgroupV2CpuMax: "max 100000",
        cgroupV1QuotaUs: null,
        cgroupV1PeriodUs: null,
        availableParallelism: 8
      })
    ).toBe(2);
  });

  it("discovers both chrome-linux64 and headless-shell binaries across Render and Playwright roots", () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "qr-pw-test-"));
    tempDirs.push(tmpRoot);

    const cwdDir = path.join(tmpRoot, "server");
    const bundledCache = path.join(cwdDir, ".playwright-browsers");
    const shellBin = path.join(
      bundledCache,
      "chromium_headless_shell-1247",
      "chrome-headless-shell-linux64",
      "chrome-headless-shell"
    );
    const fullBin = path.join(
      bundledCache,
      "chromium-1255",
      "chrome-linux64",
      "chrome"
    );
    fs.mkdirSync(path.dirname(shellBin), { recursive: true });
    fs.mkdirSync(path.dirname(fullBin), { recursive: true });
    fs.writeFileSync(shellBin, "");
    fs.writeFileSync(fullBin, "");

    const roots = getPlaywrightBrowserSearchRoots({
      env: {},
      cwd: cwdDir,
      homedir: path.join(tmpRoot, "home")
    });
    expect(roots).toContain(bundledCache);
    expect(roots).toContain("/opt/render/.cache/ms-playwright");

    const candidates = findContainerChromiumCandidates({
      env: {},
      cwd: cwdDir,
      homedir: path.join(tmpRoot, "home")
    });
    expect(candidates).toContain(shellBin);
    expect(candidates).toContain(fullBin);
    expect(findContainerChromiumExecutable({ env: {}, cwd: cwdDir, homedir: path.join(tmpRoot, "home") })).toBeTruthy();
  });

  it("formats Playwright shared-library, executable, and runtime launch failures honestly", () => {
    expect(
      getBrowserBridgeFailureMessage(
        new Error("browserType.launch: error while loading shared libraries: libnss3.so")
      )
    ).toContain("Linux system libraries");

    expect(
      getBrowserBridgeFailureMessage(
        new Error("Executable doesn't exist at /opt/render/.cache/ms-playwright/chromium/chrome")
      )
    ).toContain("No supported AI browser could be started");

    expect(
      getBrowserBridgeFailureMessage(
        new Error("AI service runtime is temporarily unavailable. Please try again in a moment.")
      )
    ).toContain("Cloud AI browser could not start on the server");

    expect(
      getBrowserBridgeFailureMessage(new BridgeGateError("Cloudflare challenge detected."))
    ).toBe("Cloudflare challenge detected.");
  });

  it("reads server GEMINI_API_KEY fallback cleanly", () => {
    process.env.GEMINI_API_KEY = "  test-gemini-key  ";
    expect(getServerFallbackGeminiKey()).toBe("test-gemini-key");
    delete process.env.GEMINI_API_KEY;
    expect(getServerFallbackGeminiKey()).toBe("");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { requestDisplayMediaWithoutFocusSwitch } from "@/client/lib/display-capture";

function makeMockStream(displaySurface?: string): MediaStream {
  return {
    getVideoTracks: () => [
      {
        getSettings: () => (displaySurface ? { displaySurface } : {})
      }
    ]
  } as unknown as MediaStream;
}

describe("display-capture no-focus-change", () => {
  const originalNavigator = globalThis.navigator;
  const originalController = (globalThis as { CaptureController?: unknown }).CaptureController;

  afterEach(() => {
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
      writable: true
    });
    if (originalController === undefined) {
      delete (globalThis as { CaptureController?: unknown }).CaptureController;
    } else {
      (globalThis as { CaptureController?: unknown }).CaptureController = originalController;
    }
    vi.restoreAllMocks();
  });

  it("locks focus with no-focus-change when sharing a browser tab or window", async () => {
    const focusCalls: string[] = [];
    const passedOptions: unknown[] = [];

    class MockCaptureController {
      setFocusBehavior(behavior: string) {
        focusCalls.push(behavior);
      }
    }

    (globalThis as { CaptureController?: unknown }).CaptureController = MockCaptureController;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      writable: true,
      value: {
        mediaDevices: {
          getDisplayMedia: vi.fn(async (opts: unknown) => {
            passedOptions.push(opts);
            return makeMockStream("browser");
          })
        }
      }
    });

    await requestDisplayMediaWithoutFocusSwitch({
      video: true,
      audio: false,
      selfBrowserSurface: "exclude",
      preferCurrentTab: false
    });

    expect(focusCalls).toEqual(["no-focus-change"]);
    const firstOpts = passedOptions[0] as Record<string, unknown>;
    expect(firstOpts.selfBrowserSurface).toBe("exclude");
    expect(firstOpts.preferCurrentTab).toBe(false);
    expect(firstOpts.controller).toBeInstanceOf(MockCaptureController);
  });

  it("skips setFocusBehavior for entire-monitor surfaces without throwing", async () => {
    const setFocusBehavior = vi.fn();

    class MockCaptureController {
      setFocusBehavior = setFocusBehavior;
    }

    (globalThis as { CaptureController?: unknown }).CaptureController = MockCaptureController;
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      writable: true,
      value: {
        mediaDevices: {
          getDisplayMedia: vi.fn(async () => makeMockStream("monitor"))
        }
      }
    });

    await requestDisplayMediaWithoutFocusSwitch({ video: true, audio: false });
    expect(setFocusBehavior).not.toHaveBeenCalled();
  });

  it("does not retry when user cancels the share prompt (NotAllowedError)", async () => {
    const getDisplayMedia = vi.fn(async () => {
      const err = new Error("Permission denied");
      err.name = "NotAllowedError";
      throw err;
    });

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      writable: true,
      value: { mediaDevices: { getDisplayMedia } }
    });

    await expect(
      requestDisplayMediaWithoutFocusSwitch({ video: true, audio: false })
    ).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(getDisplayMedia).toHaveBeenCalledTimes(1);
  });

  it("falls back cleanly if browser throws TypeError on CaptureController option", async () => {
    class MockCaptureController {
      setFocusBehavior() {}
    }
    (globalThis as { CaptureController?: unknown }).CaptureController = MockCaptureController;

    const getDisplayMedia = vi.fn(async (opts: Record<string, unknown>) => {
      if ("controller" in opts) {
        const err = new TypeError("Unsupported controller dictionary member");
        throw err;
      }
      return makeMockStream("window");
    });

    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      writable: true,
      value: { mediaDevices: { getDisplayMedia } }
    });

    const stream = await requestDisplayMediaWithoutFocusSwitch({
      video: true,
      audio: false
    });
    expect(stream).toBeTruthy();
    expect(getDisplayMedia).toHaveBeenCalledTimes(3);
  });
});

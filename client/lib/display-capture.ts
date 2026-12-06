export interface CaptureControllerLike {
  setFocusBehavior?: (behavior: "focus-captured-surface" | "no-focus-change") => void;
}

export interface DisplayCaptureRequestOptions {
  video?: MediaTrackConstraints | boolean;
  audio?: MediaTrackConstraints | boolean;
  systemAudio?: "include" | "exclude";
  monitorTypeSurfaces?: "include" | "exclude";
  windowAudio?: "include" | "exclude" | "system" | "window";
  selfBrowserSurface?: "include" | "exclude";
  surfaceSwitching?: "include" | "exclude";
  preferCurrentTab?: boolean;
}

function getCaptureControllerCtor(): (new () => CaptureControllerLike) | null {
  const g = globalThis as unknown as {
    CaptureController?: new () => CaptureControllerLike;
  };
  return typeof g.CaptureController === "function" ? g.CaptureController : null;
}

function applyNoFocusChange(
  controller: CaptureControllerLike | null,
  stream: MediaStream
): void {
  if (!controller || typeof controller.setFocusBehavior !== "function") return;
  try {
    const track = stream.getVideoTracks?.()[0];
    const surface = (track?.getSettings?.() as { displaySurface?: string } | undefined)
      ?.displaySurface;
    // Chromium permits setFocusBehavior on browser tabs and application windows;
    // entire-monitor captures throw InvalidStateError if setFocusBehavior is invoked.
    if (!surface || surface === "browser" || surface === "window") {
      controller.setFocusBehavior("no-focus-change");
    }
  } catch {
    // Gracefully ignore when browser or surface forbids conditional focus control
  }
}

/**
 * Calls getDisplayMedia with CaptureController.setFocusBehavior("no-focus-change")
 * so Chrome/Edge stay on the current app tab instead of redirecting focus to
 * the chosen tab or window.
 */
export async function requestDisplayMediaWithoutFocusSwitch(
  options: DisplayCaptureRequestOptions
): Promise<MediaStream> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getDisplayMedia !== "function"
  ) {
    throw new Error("Screen capture API unavailable.");
  }

  const ControllerCtor = getCaptureControllerCtor();
  const controller = ControllerCtor ? new ControllerCtor() : null;

  const richOptions: Record<string, unknown> = {
    video: options.video ?? true,
    audio: options.audio ?? false,
    selfBrowserSurface: options.selfBrowserSurface ?? "exclude",
    surfaceSwitching: options.surfaceSwitching ?? "include",
    preferCurrentTab: options.preferCurrentTab ?? false
  };
  if (options.systemAudio) {
    richOptions.systemAudio = options.systemAudio;
  }
  if (options.monitorTypeSurfaces) {
    richOptions.monitorTypeSurfaces = options.monitorTypeSurfaces;
  }
  if (options.windowAudio) {
    richOptions.windowAudio = options.windowAudio;
  }
  if (controller) {
    richOptions.controller = controller;
  }

  const getDisplayMedia = navigator.mediaDevices.getDisplayMedia.bind(
    navigator.mediaDevices
  );

  let stream: MediaStream;
  try {
    stream = await getDisplayMedia(richOptions as DisplayMediaStreamOptions);
  } catch (err) {
    const isOptionsUnsupported =
      err instanceof Error &&
      (err.name === "OverconstrainedError" || err.name === "TypeError");
    if (!isOptionsUnsupported) {
      throw err;
    }

    const fallbackWithController: Record<string, unknown> = {
      video: true,
      audio: Boolean(options.audio)
    };
    if (controller) {
      fallbackWithController.controller = controller;
    }

    try {
      stream = await getDisplayMedia(
        fallbackWithController as DisplayMediaStreamOptions
      );
    } catch (fallbackErr) {
      if (
        controller &&
        fallbackErr instanceof Error &&
        fallbackErr.name === "TypeError"
      ) {
        stream = await getDisplayMedia({
          video: true,
          audio: Boolean(options.audio)
        });
      } else {
        throw fallbackErr;
      }
    }
  }

  // Must run synchronously right after getDisplayMedia resolves before Chromium finalizes focus
  applyNoFocusChange(controller, stream);
  return stream;
}

function drawSourceToScaledPng(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxDim = 1440
): string {
  const safeW = Math.max(1, srcWidth);
  const safeH = Math.max(1, srcHeight);
  const scale =
    safeW > maxDim || safeH > maxDim ? Math.min(maxDim / safeW, maxDim / safeH) : 1;

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(safeW * scale));
  canvas.height = Math.max(1, Math.round(safeH * scale));
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  }
  const out = canvas.toDataURL("image/png");
  canvas.width = 0;
  canvas.height = 0;
  return out;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Frame capture timed out")), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * Grabs a single composited frame directly from a live display MediaStream
 * and scales it to <= maxDim in one canvas pass (avoids double PNG encode/decode).
 */
export async function captureDisplayFrameDataUrl(
  stream: MediaStream,
  maxDim = 1440
): Promise<string> {
  const videoTrack = stream.getVideoTracks?.()[0];
  const ImageCaptureCtor = (globalThis as unknown as {
    ImageCapture?: new (track: MediaStreamTrack) => {
      grabFrame: () => Promise<ImageBitmap>;
    };
  }).ImageCapture;

  if (ImageCaptureCtor && videoTrack && videoTrack.readyState === "live") {
    try {
      const imageCapture = new ImageCaptureCtor(videoTrack);
      const bitmap = await withTimeout(imageCapture.grabFrame(), 900);
      try {
        if (bitmap.width > 0 && bitmap.height > 0) {
          return drawSourceToScaledPng(bitmap, bitmap.width, bitmap.height, maxDim);
        }
      } finally {
        bitmap.close?.();
      }
    } catch {
      // Fall through to offscreen <video> frame capture if ImageCapture fails
    }
  }

  const video = document.createElement("video");
  video.srcObject = stream;
  video.muted = true;
  video.playsInline = true;
  video.autoplay = true;

  try {
    await video.play().catch(() => {});

    await new Promise<void>((resolve) => {
      if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        video.onloadeddata = null;
        video.oncanplay = null;
        video.onresize = null;
        resolve();
      };
      const check = () => {
        if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
          done();
        }
      };
      const timer = setTimeout(done, 2000);
      video.onloadeddata = check;
      video.oncanplay = check;
      video.onresize = check;
    });

    // Ensure at least one video frame has been painted when capturing an unfocused background tab
    const videoWithRvf = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
    };
    if (typeof videoWithRvf.requestVideoFrameCallback === "function") {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, 140);
        videoWithRvf.requestVideoFrameCallback!(() => {
          clearTimeout(timer);
          resolve();
        });
      });
    }

    return drawSourceToScaledPng(
      video,
      video.videoWidth || 1280,
      video.videoHeight || 720,
      maxDim
    );
  } finally {
    video.pause();
    video.srcObject = null;
  }
}

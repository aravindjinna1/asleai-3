import fs from "fs";
import os from "os";
import path from "path";
import { pipeline as streamPipeline } from "stream/promises";
import { cleanInterviewTranscript } from "../../shared/interview-helpers";
import {
  deduplicateRepeatedPhrases,
  formatLiveStreamingDraft
} from "../../shared/listen-transcript";
import type { LocalSpeechEngineId, SpeechEngineInfo } from "../../shared/types";
import { logger } from "../utils/logger";
import {
  findOnnxRuntimeNodeWinBinDir,
  findSherpaNativePackageDir,
  isMissingNativeSpeechAddonError,
  isNativeBindingLoadError,
  prependDirToPathEnv
} from "./speech.helpers";

const SPEECH_CACHE_DIR = path.join(os.tmpdir(), "ai-bridge-speech");
const TRANSFORMERS_CACHE_DIR = path.join(SPEECH_CACHE_DIR, "transformers");
const ZIPFORMER_CACHE_DIR = path.join(SPEECH_CACHE_DIR, "zipformer-en");

const MOONSHINE_MODEL =
  process.env.AI_BRIDGE_MOONSHINE_MODEL?.trim() || "onnx-community/moonshine-base-ONNX";
const WHISPER_FALLBACK_MODEL =
  process.env.AI_BRIDGE_WHISPER_MODEL?.trim() || "onnx-community/whisper-base.en";

const ZIPFORMER_BASE_URL =
  "https://huggingface.co/csukuangfj/sherpa-onnx-streaming-zipformer-en-2023-06-26/resolve/main";
const ZIPFORMER_FILES = {
  encoder: "encoder-epoch-99-avg-1-chunk-16-left-128.int8.onnx",
  decoder: "decoder-epoch-99-avg-1-chunk-16-left-128.int8.onnx",
  joiner: "joiner-epoch-99-avg-1-chunk-16-left-128.int8.onnx",
  tokens: "tokens.txt"
} as const;

export function extractSpeechErrorMessage(err: unknown): string {
  if (!err) return "Unknown speech service error";
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message || err.name || "Unknown error";
  if (typeof err === "object") {
    const rec = err as {
      message?: unknown;
      reason?: unknown;
      code?: unknown;
      error?: { message?: unknown } | unknown;
    };
    if (rec.error && typeof rec.error === "object" && "message" in rec.error) {
      const nestedMsg = String((rec.error as { message?: unknown }).message || "").trim();
      if (nestedMsg) return nestedMsg;
    }
    if (typeof rec.message === "string" && rec.message.trim()) return rec.message.trim();
    if (typeof rec.reason === "string" && rec.reason.trim()) return rec.reason.trim();
    if (typeof rec.code === "number" || typeof rec.code === "string") {
      return `WebSocket close code ${rec.code}`;
    }
    try {
      const json = JSON.stringify(err);
      if (json && json !== "{}") return json;
    } catch {}
  }
  return "Speech connection interrupted";
}

interface TextStreamerLike {
  put?: (value: unknown) => void;
  end?: () => void;
}

type AsrPipelineFn = ((
  audio: Float32Array,
  options?: {
    task?: "transcribe" | "translate";
    return_timestamps?: boolean;
    chunk_length_s?: number;
    stride_length_s?: number;
    streamer?: TextStreamerLike;
  }
) => Promise<{ text?: string } | null>) & {
  tokenizer?: unknown;
};

interface OnlineStreamLike {
  acceptWaveform: (obj: { sampleRate: number; samples: Float32Array }) => void;
  inputFinished: () => void;
}

interface OnlineRecognizerLike {
  createStream: () => OnlineStreamLike;
  isReady: (stream: OnlineStreamLike) => boolean;
  decode: (stream: OnlineStreamLike) => void;
  isEndpoint: (stream: OnlineStreamLike) => boolean;
  reset: (stream: OnlineStreamLike) => void;
  getResult: (stream: OnlineStreamLike) => { text?: string };
}

interface ActiveAsrPipeline {
  fn: AsrPipelineFn;
  engine: "local-moonshine" | "local-whisper";
  model: string;
}

let activePipelinePromise: Promise<ActiveAsrPipeline> | null = null;
let streamingRecognizerPromise: Promise<OnlineRecognizerLike> | null = null;
let streamingRecognizerReady = false;
let transformersModulePromise: Promise<typeof import("@huggingface/transformers")> | null = null;
let asrInferenceLock: Promise<void> = Promise.resolve();

function runWithAsrLock<T>(task: () => Promise<T>): Promise<T> {
  const prev = asrInferenceLock;
  let release!: () => void;
  asrInferenceLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  return prev.then(task).finally(() => {
    release();
  });
}

const SILENCE_HALLUCINATIONS = new Set([
  "you",
  "you.",
  "thank you",
  "thank you.",
  "thanks for watching",
  "thanks for watching.",
  "thank you for watching",
  "thank you for watching.",
  "bye",
  "bye.",
  "bye-bye",
  "bye-bye.",
  "okay",
  "okay.",
  "ok",
  "ok.",
  "yeah",
  "uh",
  "um",
  "hmm",
  "subtitles by",
  "amara.org",
  "[blank_audio]",
  "[silence]",
  "[music]",
  "(music)",
  "(silence)",
  "[applause]",
  "..."
]);

function ensureDir(dir: string): void {
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // Non-fatal
  }
}

function ensureOnnxRuntimeLibraryPath(): void {
  if (process.platform !== "win32") return;
  const searchRoots = [process.cwd()];
  try {
    if (typeof require === "function") {
      searchRoots.unshift(path.dirname(require.resolve("onnxruntime-node/package.json")));
    }
  } catch {
    // Ignore if onnxruntime-node is unresolved
  }
  const binDir = findOnnxRuntimeNodeWinBinDir(searchRoots, process.platform, process.arch);
  if (!binDir) return;
  process.env.PATH = prependDirToPathEnv(process.env.PATH, binDir);
  if (typeof process.env.Path === "string") {
    process.env.Path = prependDirToPathEnv(process.env.Path, binDir);
  }
}

function tryLoadNativeOnnxRuntimeNode(): { ok: true } | { ok: false; error: unknown } {
  ensureOnnxRuntimeLibraryPath();
  try {
    if (typeof require === "function") {
      require("onnxruntime-node");
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error };
  }
}

async function loadTransformersWithWasmFallback(): Promise<typeof import("@huggingface/transformers")> {
  const wasmDistDir = path.join(process.cwd(), "node_modules", "onnxruntime-web", "dist");
  const ortBundlePath = path.join(wasmDistDir, "ort.wasm.bundle.min.mjs");
  const wasmBinaryPath = path.join(wasmDistDir, "ort-wasm-simd-threaded.wasm");
  const { pathToFileURL } = await import("url");
  const dynamicImport = new Function("id", "return import(id)") as (id: string) => Promise<Record<string, unknown>>;
  const ortWeb = (await dynamicImport(pathToFileURL(ortBundlePath).href)) as {
    env?: {
      wasm?: {
        wasmBinary?: Uint8Array;
        wasmPaths?: Record<string, string>;
        numThreads?: number;
      };
    };
  };

  if (ortWeb.env?.wasm && fs.existsSync(wasmBinaryPath)) {
    ortWeb.env.wasm.wasmBinary = fs.readFileSync(wasmBinaryPath);
    ortWeb.env.wasm.numThreads = 1;
    ortWeb.env.wasm.wasmPaths = {};
  }

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodeModule = require("module") as {
    _load: (request: string, parent: unknown, isMain: boolean) => unknown;
  };
  const origLoad = nodeModule._load;
  nodeModule._load = function patchedOnnxLoad(request: string, parent: unknown, isMain: boolean) {
    if (request === "onnxruntime-node") {
      return ortWeb;
    }
    return origLoad.call(this, request, parent, isMain);
  };

  try {
    const tf = await import("@huggingface/transformers");
    const onnxEnv = tf.env?.backends?.onnx as { wasm?: { wasmPaths?: unknown } } | undefined;
    if (onnxEnv?.wasm) {
      onnxEnv.wasm.wasmPaths = undefined;
    }
    return tf;
  } finally {
    nodeModule._load = origLoad;
  }
}

async function loadTransformers() {
  if (!transformersModulePromise) {
    transformersModulePromise = (async () => {
      const nativeCheck = tryLoadNativeOnnxRuntimeNode();
      if (nativeCheck.ok) {
        return import("@huggingface/transformers");
      }

      if (isNativeBindingLoadError(nativeCheck.error)) {
        logger.info("Native onnxruntime-node binding unavailable; using WebAssembly speech runtime.");
        return loadTransformersWithWasmFallback();
      }

      return import("@huggingface/transformers");
    })().catch((err) => {
      transformersModulePromise = null;
      throw err;
    });
  }
  return transformersModulePromise;
}

async function ensureFileDownloaded(url: string, destPath: string): Promise<void> {
  try {
    if (fs.existsSync(destPath) && fs.statSync(destPath).size > 100) {
      return;
    }
  } catch {}

  const tmpPath = `${destPath}.tmp-${process.pid}-${Date.now()}`;
  const res = await fetch(url);
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status} downloading ${path.basename(destPath)}`);
  }

  try {
    const outStream = fs.createWriteStream(tmpPath);
    await streamPipeline(res.body as unknown as NodeJS.ReadableStream, outStream);
    fs.renameSync(tmpPath, destPath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}

function ensureSherpaNativeLibraryPath(): void {
  if (process.platform !== "win32") return;
  const searchRoots = [process.cwd()];
  try {
    if (typeof require === "function") {
      searchRoots.unshift(path.dirname(path.dirname(require.resolve("sherpa-onnx-node/package.json"))));
    }
  } catch {
    // Ignore if sherpa-onnx-node is unresolved
  }
  const nativeDir = findSherpaNativePackageDir(searchRoots, process.platform, process.arch);
  if (!nativeDir) return;
  process.env.PATH = prependDirToPathEnv(process.env.PATH, nativeDir);
  if (typeof process.env.Path === "string") {
    process.env.Path = prependDirToPathEnv(process.env.Path, nativeDir);
  }
}

async function loadSherpaOnnx(): Promise<{
  OnlineRecognizer: new (cfg: Record<string, unknown>) => OnlineRecognizerLike;
}> {
  ensureSherpaNativeLibraryPath();
  if (typeof require === "function") {
    return require("sherpa-onnx-node") as {
      OnlineRecognizer: new (cfg: Record<string, unknown>) => OnlineRecognizerLike;
    };
  }
  const dynamicImport = new Function("id", "return import(id)") as (id: string) => Promise<unknown>;
  const mod = (await dynamicImport("sherpa-onnx-node")) as {
    default?: { OnlineRecognizer: new (cfg: Record<string, unknown>) => OnlineRecognizerLike };
    OnlineRecognizer?: new (cfg: Record<string, unknown>) => OnlineRecognizerLike;
  };
  const resolved = mod.default?.OnlineRecognizer ? mod.default : mod;
  if (!resolved.OnlineRecognizer) {
    throw new Error("sherpa-onnx-node OnlineRecognizer export missing");
  }
  return resolved as {
    OnlineRecognizer: new (cfg: Record<string, unknown>) => OnlineRecognizerLike;
  };
}

async function getStreamingRecognizer(): Promise<OnlineRecognizerLike> {
  if (!streamingRecognizerPromise) {
    ensureDir(ZIPFORMER_CACHE_DIR);
    streamingRecognizerPromise = (async () => {
      try {
        const sherpa = await loadSherpaOnnx();

        const encoderPath = path.join(ZIPFORMER_CACHE_DIR, ZIPFORMER_FILES.encoder);
        const decoderPath = path.join(ZIPFORMER_CACHE_DIR, ZIPFORMER_FILES.decoder);
        const joinerPath = path.join(ZIPFORMER_CACHE_DIR, ZIPFORMER_FILES.joiner);
        const tokensPath = path.join(ZIPFORMER_CACHE_DIR, ZIPFORMER_FILES.tokens);

        await Promise.all([
          ensureFileDownloaded(`${ZIPFORMER_BASE_URL}/${ZIPFORMER_FILES.encoder}`, encoderPath),
          ensureFileDownloaded(`${ZIPFORMER_BASE_URL}/${ZIPFORMER_FILES.decoder}`, decoderPath),
          ensureFileDownloaded(`${ZIPFORMER_BASE_URL}/${ZIPFORMER_FILES.joiner}`, joinerPath),
          ensureFileDownloaded(`${ZIPFORMER_BASE_URL}/${ZIPFORMER_FILES.tokens}`, tokensPath)
        ]);

        const recognizer = new sherpa.OnlineRecognizer({
          featConfig: { sampleRate: 16000, featureDim: 80 },
          modelConfig: {
            transducer: {
              encoder: encoderPath,
              decoder: decoderPath,
              joiner: joinerPath
            },
            tokens: tokensPath,
            numThreads: 2,
            provider: "cpu",
            debug: 0
          },
          decodingMethod: "greedy_search",
          maxActivePaths: 4,
          enableEndpoint: 1,
          rule1MinTrailingSilence: 2.4,
          rule2MinTrailingSilence: 0.75,
          rule3MinUtteranceLength: 20
        });

        streamingRecognizerReady = true;
        return recognizer;
      } catch (err) {
        streamingRecognizerPromise = null;
        streamingRecognizerReady = false;
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`Streaming Zipformer initialization failed: ${msg}`);
      }
    })();
  }
  return streamingRecognizerPromise;
}

export async function getAsrPipeline(): Promise<ActiveAsrPipeline> {
  if (!activePipelinePromise) {
    ensureDir(TRANSFORMERS_CACHE_DIR);
    activePipelinePromise = (async () => {
      const transformers = await loadTransformers();
      transformers.env.cacheDir = TRANSFORMERS_CACHE_DIR;
      transformers.env.allowLocalModels = true;

      try {
        const fn = (await transformers.pipeline("automatic-speech-recognition", MOONSHINE_MODEL, {
          dtype: "q8"
        })) as unknown as AsrPipelineFn;
        return { fn, engine: "local-moonshine", model: MOONSHINE_MODEL };
      } catch (moonshineErr) {
        logger.warn("Moonshine ASR init failed, falling back to Whisper Base", {
          error: moonshineErr instanceof Error ? moonshineErr.message : String(moonshineErr)
        });
        try {
          const fn = (await transformers.pipeline(
            "automatic-speech-recognition",
            WHISPER_FALLBACK_MODEL,
            { dtype: "q8" }
          )) as unknown as AsrPipelineFn;
          return { fn, engine: "local-whisper", model: WHISPER_FALLBACK_MODEL };
        } catch (whisperErr) {
          activePipelinePromise = null;
          const msg = whisperErr instanceof Error ? whisperErr.message : "Could not load local speech model.";
          throw new Error(`Local speech initialization failed: ${msg}`);
        }
      }
    })();
  }
  return activePipelinePromise;
}

export function warmUpLocalWhisper(): void {
  Promise.allSettled([getStreamingRecognizer(), getAsrPipeline()]).then((results) => {
    const [streamingRes, asrRes] = results;
    if (streamingRes.status === "rejected") {
      if (isMissingNativeSpeechAddonError(streamingRes.reason)) {
        logger.info("Streaming Zipformer native addon unavailable; using local Moonshine/Whisper ASR.");
      } else {
        logger.warn("Local speech warm-up deferred", {
          error:
            streamingRes.reason instanceof Error
              ? streamingRes.reason.message
              : String(streamingRes.reason)
        });
      }
    }
    if (asrRes.status === "rejected") {
      logger.warn("Local speech warm-up deferred", {
        error: asrRes.reason instanceof Error ? asrRes.reason.message : String(asrRes.reason)
      });
    }
  });
}

export const warmUpLocalSpeechModels = warmUpLocalWhisper;

export function getSpeechEngineInfo(): SpeechEngineInfo {
  const engine: LocalSpeechEngineId = streamingRecognizerReady ? "local-streaming" : "local-moonshine";
  return {
    engine,
    model:
      engine === "local-streaming"
        ? "zipformer-en-int8 + moonshine-base-q8"
        : MOONSHINE_MODEL,
    label:
      engine === "local-streaming"
        ? "Local Streaming ASR (Zipformer + Moonshine)"
        : "Local Moonshine Base (Real-Time)"
  };
}

export interface LocalStreamingSession {
  pushPcm16: (
    pcmInt16Buffer: Buffer,
    options?: { capitalizeStart?: boolean }
  ) => { text: string; rawText: string; isEndpoint: boolean };
  finish: (options?: { capitalizeStart?: boolean }) => { text: string; rawText: string };
  reset: () => void;
}

/**
 * Creates a low-latency (~12ms/chunk) streaming Zipformer recognizer session.
 * Delivers instant word-by-word text updates on incoming 50ms PCM16 frames.
 */
export async function createLocalStreamingSession(): Promise<LocalStreamingSession> {
  const recognizer = await getStreamingRecognizer();
  let stream = recognizer.createStream();
  let inputFinishedCalled = false;
  let runningPeak = 0.25;

  const replaceFreshStream = () => {
    stream = recognizer.createStream();
    inputFinishedCalled = false;
    runningPeak = 0.25;
  };

  const decodeInt16Chunk = (pcmInt16Buffer: Buffer): Float32Array | null => {
    if (!Buffer.isBuffer(pcmInt16Buffer) || pcmInt16Buffer.length < 2) return null;
    const n = Math.floor(pcmInt16Buffer.length / 2);
    const samples = new Float32Array(n);
    let chunkPeak = 0;

    for (let i = 0; i < n; i++) {
      const s = pcmInt16Buffer.readInt16LE(i * 2) / 32768;
      samples[i] = s;
      const abs = Math.abs(s);
      if (abs > chunkPeak) chunkPeak = abs;
    }

    // Gentle smoothed AGC so quiet earbuds / call levels decode crisply in Zipformer without distortion
    if (chunkPeak > 0.008) {
      runningPeak = runningPeak * 0.85 + chunkPeak * 0.15;
    }
    const gain = runningPeak > 0.01 && runningPeak < 0.22 ? Math.min(4.5, 0.22 / runningPeak) : 1;
    if (gain > 1.05) {
      for (let i = 0; i < n; i++) {
        const scaled = samples[i] * gain;
        samples[i] = Math.max(-0.95, Math.min(0.95, scaled));
      }
    }
    return samples;
  };

  return {
    pushPcm16(pcmInt16Buffer, options = {}) {
      if (inputFinishedCalled) {
        // Sherpa-ONNX C++ OnlineStream throws fatal std::runtime_error if acceptWaveform runs after inputFinished()
        replaceFreshStream();
      }
      const samples = decodeInt16Chunk(pcmInt16Buffer);
      if (samples && samples.length > 0) {
        stream.acceptWaveform({ sampleRate: 16000, samples });
        while (recognizer.isReady(stream)) {
          recognizer.decode(stream);
        }
      }
      const rawText = String(recognizer.getResult(stream)?.text || "").trim();
      const text = formatLiveStreamingDraft(rawText, {
        capitalizeStart: options.capitalizeStart !== false
      });
      return {
        text,
        rawText,
        isEndpoint: recognizer.isEndpoint(stream)
      };
    },
    finish(options = {}) {
      try {
        if (!inputFinishedCalled) {
          inputFinishedCalled = true;
          stream.inputFinished();
        }
        while (recognizer.isReady(stream)) {
          recognizer.decode(stream);
        }
      } catch {}
      const rawText = String(recognizer.getResult(stream)?.text || "").trim();
      const text = formatLiveStreamingDraft(rawText, {
        capitalizeStart: options.capitalizeStart !== false
      });
      // Always allocate a fresh OnlineStream instead of calling acceptWaveform on a finished C++ stream
      replaceFreshStream();
      return { text, rawText };
    },
    reset() {
      replaceFreshStream();
    }
  };
}

export function preparePcmFloat32(pcmInt16Buffer: Buffer): {
  float32: Float32Array | null;
  rms: number;
  peak: number;
} {
  if (!Buffer.isBuffer(pcmInt16Buffer) || pcmInt16Buffer.length < 3200) {
    return { float32: null, rms: 0, peak: 0 };
  }

  const sampleCount = Math.floor(pcmInt16Buffer.length / 2);
  const raw = new Float32Array(sampleCount);
  let sumSq = 0;
  let peak = 0;

  for (let i = 0; i < sampleCount; i++) {
    const s = pcmInt16Buffer.readInt16LE(i * 2) / 32768;
    raw[i] = s;
    sumSq += s * s;
    const abs = Math.abs(s);
    if (abs > peak) peak = abs;
  }

  const rms = Math.sqrt(sumSq / sampleCount);
  if (rms < 0.0022 && peak < 0.012) {
    return { float32: null, rms, peak };
  }

  // Frame-level RMS scanning (20ms frames = 320 samples) prevents transient clicks from trimming quiet speech
  const frameLen = 320;
  const frameCount = Math.max(1, Math.floor(sampleCount / frameLen));
  const frameRms = new Float32Array(frameCount);
  for (let f = 0; f < frameCount; f++) {
    const offset = f * frameLen;
    let fSq = 0;
    for (let j = 0; j < frameLen; j++) {
      const v = raw[offset + j];
      fSq += v * v;
    }
    frameRms[f] = Math.sqrt(fSq / frameLen);
  }

  const sortedRms = Array.from(frameRms).sort((a, b) => a - b);
  const p90Rms = sortedRms[Math.min(sortedRms.length - 1, Math.floor(sortedRms.length * 0.9))] || rms;
  const activeRmsThresh = Math.max(0.0024, p90Rms * 0.12);

  let firstActiveFrame = 0;
  let lastActiveFrame = frameCount - 1;
  while (firstActiveFrame < frameCount && frameRms[firstActiveFrame] < activeRmsThresh) {
    firstActiveFrame++;
  }
  while (lastActiveFrame > firstActiveFrame && frameRms[lastActiveFrame] < activeRmsThresh) {
    lastActiveFrame--;
  }

  const padSamples = 2000; // 125ms generous onset/release padding for plosive consonants
  const trimStart = Math.max(0, firstActiveFrame * frameLen - padSamples);
  const trimEnd = Math.min(sampleCount, (lastActiveFrame + 1) * frameLen + padSamples);
  const sliced = raw.subarray(trimStart, trimEnd);

  if (sliced.length < 2400) {
    return { float32: null, rms, peak };
  }

  // Soft-limited RMS normalization boosts quiet earbuds/speakers cleanly without letting spikes ruin gain
  const normalized = new Float32Array(sliced.length);
  const effectiveRms = Math.max(rms, p90Rms);
  const gain = effectiveRms > 0.0025 && effectiveRms < 0.18 ? Math.min(7, 0.18 / effectiveRms) : 1;

  for (let i = 0; i < sliced.length; i++) {
    const scaled = sliced[i] * gain;
    const abs = Math.abs(scaled);
    if (abs <= 0.85) {
      normalized[i] = scaled;
    } else {
      const sign = scaled < 0 ? -1 : 1;
      normalized[i] = sign * (0.85 + 0.15 * Math.tanh((abs - 0.85) / 0.15));
    }
  }

  return { float32: normalized, rms, peak };
}

export function cleanTranscriptText(rawText: string, rms = 1): string {
  if (!rawText || typeof rawText !== "string") return "";
  const preCleaned = rawText
    .replace(/\[BLANK_AUDIO\]/gi, "")
    .replace(/\[MUSIC\]/gi, "")
    .replace(/\[SILENCE\]/gi, "")
    .replace(/\(music\)/gi, "")
    .replace(/\(silence\)/gi, "")
    .replace(/\[inaudible\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!preCleaned) return "";
  const deduped = deduplicateRepeatedPhrases(preCleaned);
  if (!deduped) return "";
  const lower = deduped.toLowerCase();
  if (SILENCE_HALLUCINATIONS.has(lower) && rms < 0.08) {
    return "";
  }
  if (/^[^\w]+$/.test(deduped)) return "";
  return cleanInterviewTranscript(deduped);
}

export function wrapPcm16AsWav(pcmInt16Buffer: Buffer, sampleRate = 16000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmInt16Buffer.length;

  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmInt16Buffer]);
}

function createTextStreamer(
  transformers: typeof import("@huggingface/transformers"),
  engine: "local-moonshine" | "local-whisper",
  tokenizer: unknown,
  onPiece: (piece: string) => void
): TextStreamerLike | undefined {
  if (!tokenizer) return undefined;
  const record = transformers as unknown as {
    TextStreamer?: new (
      tok: unknown,
      opts: { skip_prompt?: boolean; skip_special_tokens?: boolean; callback_function?: (p: string) => void }
    ) => TextStreamerLike;
    WhisperTextStreamer?: new (
      tok: unknown,
      opts: { skip_prompt?: boolean; skip_special_tokens?: boolean; callback_function?: (p: string) => void }
    ) => TextStreamerLike;
  };
  const Ctor =
    engine === "local-moonshine"
      ? record.TextStreamer || record.WhisperTextStreamer
      : record.WhisperTextStreamer || record.TextStreamer;
  if (!Ctor) return undefined;
  try {
    return new Ctor(tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: onPiece
    });
  } catch {
    return undefined;
  }
}

export async function transcribePcm16Streaming(
  pcmInt16Buffer: Buffer,
  options: {
    onPartialText?: (partialText: string) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{
  ok: boolean;
  text: string;
  skippedSilence?: boolean;
  engine?: LocalSpeechEngineId;
  durationMs: number;
}> {
  const startMs = Date.now();
  const { float32, rms } = preparePcmFloat32(pcmInt16Buffer);
  if (!float32) {
    return { ok: true, text: "", skippedSilence: true, durationMs: Date.now() - startMs };
  }

  if (options.signal?.aborted) {
    return { ok: true, text: "", skippedSilence: true, durationMs: Date.now() - startMs };
  }

  const [transformers, asr] = await Promise.all([loadTransformers(), getAsrPipeline()]);
  if (options.signal?.aborted) {
    return { ok: true, text: "", skippedSilence: true, durationMs: Date.now() - startMs };
  }

  let streamedRaw = "";
  let lastPartialEmitted = "";

  const streamer = options.onPartialText
    ? createTextStreamer(transformers, asr.engine, asr.fn.tokenizer, (piece: string) => {
        if (options.signal?.aborted) return;
        streamedRaw += piece;
        const partialClean = cleanTranscriptText(streamedRaw, rms);
        if (partialClean && partialClean !== lastPartialEmitted) {
          lastPartialEmitted = partialClean;
          options.onPartialText?.(partialClean);
        }
      })
    : undefined;

  const isLongBuffer = float32.length > 16000 * 24;
  const inferOptions: {
    chunk_length_s?: number;
    stride_length_s?: number;
    streamer?: TextStreamerLike;
  } = {};

  if (isLongBuffer) {
    inferOptions.chunk_length_s = 12;
    inferOptions.stride_length_s = 2;
  }
  if (streamer) {
    inferOptions.streamer = streamer;
  }

  const result = await runWithAsrLock(async () => {
    if (options.signal?.aborted) {
      return null;
    }
    return asr.fn(float32, inferOptions);
  });
  if (options.signal?.aborted && !result) {
    return { ok: true, text: "", skippedSilence: true, durationMs: Date.now() - startMs };
  }
  const text = cleanTranscriptText(result?.text || streamedRaw || "", rms);
  return {
    ok: true,
    text,
    engine: asr.engine,
    durationMs: Date.now() - startMs
  };
}

export async function transcribePcm16(
  pcmInt16Buffer: Buffer
): Promise<{
  ok: boolean;
  text: string;
  skippedSilence?: boolean;
  engine?: LocalSpeechEngineId;
  durationMs: number;
}> {
  return transcribePcm16Streaming(pcmInt16Buffer);
}

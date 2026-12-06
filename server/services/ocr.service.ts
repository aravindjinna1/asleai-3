import type { Worker } from "tesseract.js";
import { PNG } from "pngjs";
import crypto from "crypto";
import os from "os";
import path from "path";
import fs from "fs";

const MAX_EXTRACTED_CHARS = 16000;
const TESSDATA_CACHE_DIR = path.join(os.tmpdir(), "ai-bridge-tessdata");
const OCR_CACHE_TTL_MS = 120_000;
const OCR_CACHE_MAX_ENTRIES = 16;

let workerPromise: Promise<Worker> | null = null;
const inFlightOcr = new Map<string, Promise<OcrExtractionResult>>();
const ocrResultCache = new Map<string, { expiresAt: number; result: OcrExtractionResult }>();

function ensureCacheDir(): void {
  try {
    fs.mkdirSync(TESSDATA_CACHE_DIR, { recursive: true });
  } catch {
    // Non-fatal
  }
}

export async function getOcrWorker(): Promise<Worker> {
  if (!workerPromise) {
    ensureCacheDir();
    workerPromise = (async () => {
      try {
        const { createWorker, PSM } = await import("tesseract.js");
        const worker = await createWorker("eng", 1, {
          cachePath: TESSDATA_CACHE_DIR,
          logger: () => {}
        });
        await worker.setParameters({
          tessedit_pageseg_mode: PSM.AUTO,
          preserve_interword_spaces: "1"
        });
        return worker;
      } catch (err) {
        workerPromise = null;
        const msg = err instanceof Error ? err.message : "Could not load Tesseract.js worker.";
        throw new Error(`OCR engine initialization failed: ${msg}`);
      }
    })();
  }
  return workerPromise;
}

export async function prewarmOcrWorker(): Promise<void> {
  await getOcrWorker();
}

export async function terminateOcrWorker(): Promise<void> {
  if (!workerPromise) return;
  try {
    const worker = await workerPromise;
    await worker.terminate();
  } catch {
    // Ignore cleanup errors
  } finally {
    workerPromise = null;
  }
}

function isPngBuffer(buf: Buffer): boolean {
  return (
    Buffer.isBuffer(buf) &&
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  );
}

export interface PreprocessResult {
  buffer: Buffer | null;
  invertedForDarkMode: boolean;
  width: number;
  height: number;
}

export function preprocessPngBuffer(inputBuffer: Buffer): PreprocessResult {
  if (!isPngBuffer(inputBuffer)) {
    return { buffer: inputBuffer, invertedForDarkMode: false, width: 0, height: 0 };
  }

  let png: PNG | null = PNG.sync.read(inputBuffer);
  const srcWidth = png.width;
  const srcHeight = png.height;
  const totalPixels = srcWidth * srcHeight;

  if (!totalPixels) {
    throw new Error("Captured screenshot has zero dimensions.");
  }

  const gray = new Uint8Array(totalPixels);
  let sumLum = 0;
  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const r = png.data[idx];
    const g = png.data[idx + 1];
    const b = png.data[idx + 2];
    const a = png.data[idx + 3] / 255;
    const cr = r * a + 255 * (1 - a);
    const cg = g * a + 255 * (1 - a);
    const cb = b * a + 255 * (1 - a);
    const lum = Math.max(0, Math.min(255, Math.round(0.299 * cr + 0.587 * cg + 0.114 * cb)));
    gray[i] = lum;
    sumLum += lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const avgLum = sumLum / totalPixels;
  const invertedForDarkMode = avgLum < 115;
  const actualRange = maxLum - minLum;
  const shouldStretch = actualRange >= 12 && actualRange < 190;

  const normalized = new Uint8Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    let val = gray[i];
    if (shouldStretch) {
      val = Math.round(((val - minLum) * 255) / actualRange);
      val = Math.max(0, Math.min(255, val));
    }
    if (invertedForDarkMode) {
      val = 255 - val;
    }
    normalized[i] = val;
  }

  const scale = srcWidth < 1150 && srcWidth * 2 <= 2400 && srcHeight * 2 <= 2400 ? 2 : 1;
  const outWidth = srcWidth * scale;
  const outHeight = srcHeight * scale;
  const outPng = new PNG({ width: outWidth, height: outHeight });

  if (scale === 1) {
    for (let i = 0; i < totalPixels; i++) {
      const v = normalized[i];
      const o = i * 4;
      outPng.data[o] = v;
      outPng.data[o + 1] = v;
      outPng.data[o + 2] = v;
      outPng.data[o + 3] = 255;
    }
  } else {
    for (let y = 0; y < outHeight; y++) {
      const fy = y / 2;
      const y0 = Math.min(srcHeight - 1, Math.floor(fy));
      const y1 = Math.min(srcHeight - 1, y0 + 1);
      const wy = fy - y0;
      const outRow = y * outWidth;
      for (let x = 0; x < outWidth; x++) {
        const fx = x / 2;
        const x0 = Math.min(srcWidth - 1, Math.floor(fx));
        const x1 = Math.min(srcWidth - 1, x0 + 1);
        const wx = fx - x0;

        const p00 = normalized[y0 * srcWidth + x0];
        const p10 = normalized[y0 * srcWidth + x1];
        const p01 = normalized[y1 * srcWidth + x0];
        const p11 = normalized[y1 * srcWidth + x1];
        const top = p00 + (p10 - p00) * wx;
        const bottom = p01 + (p11 - p01) * wx;
        const v = Math.round(top + (bottom - top) * wy);

        const o = (outRow + x) * 4;
        outPng.data[o] = v;
        outPng.data[o + 1] = v;
        outPng.data[o + 2] = v;
        outPng.data[o + 3] = 255;
      }
    }
  }

  png = null;
  const outBuffer = PNG.sync.write(outPng);
  return {
    buffer: outBuffer,
    invertedForDarkMode,
    width: outWidth,
    height: outHeight
  };
}

export function cleanOcrText(rawText: string): string {
  if (!rawText || typeof rawText !== "string") return "";

  const normalized = rawText
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\t/g, "  ");

  const rawLines = normalized.split("\n");
  const cleanedLines: string[] = [];
  let blankStreak = 0;

  for (const rawLine of rawLines) {
    const rtrimmed = rawLine.replace(/[ \t]+$/g, "");
    if (!rtrimmed.trim()) {
      blankStreak++;
      if (blankStreak <= 1 && cleanedLines.length > 0) {
        cleanedLines.push("");
      }
      continue;
    }

    const match = rtrimmed.match(/^(\s*)(.*)$/);
    const leading = match ? match[1].slice(0, 12) : "";
    const body = match ? match[2].replace(/ {3,}/g, " ") : rtrimmed.trim();

    if (body.length === 1 && !/[a-zA-Z0-9{}()[\];:+*/=<>?!#]/.test(body)) {
      continue;
    }

    blankStreak = 0;
    cleanedLines.push(`${leading}${body}`);
  }

  let text = cleanedLines.join("\n").trim();

  if (text.length > MAX_EXTRACTED_CHARS) {
    text = `${text.slice(0, MAX_EXTRACTED_CHARS).trimEnd()}\n\n[...Truncated: extracted screen text exceeded ${MAX_EXTRACTED_CHARS} characters]`;
  }

  return text;
}

export interface OcrExtractionResult {
  ok: boolean;
  text?: string;
  code?: string;
  error?: string;
  confidence: number | null;
  lineCount?: number;
  charCount?: number;
  invertedForDarkMode?: boolean;
}

function hashImageBuffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function getCachedOcrResult(hash: string): OcrExtractionResult | null {
  const entry = ocrResultCache.get(hash);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    ocrResultCache.delete(hash);
    return null;
  }
  return entry.result;
}

function setCachedOcrResult(hash: string, result: OcrExtractionResult): void {
  if (ocrResultCache.size >= OCR_CACHE_MAX_ENTRIES) {
    const oldestKey = ocrResultCache.keys().next().value;
    if (oldestKey) ocrResultCache.delete(oldestKey);
  }
  ocrResultCache.set(hash, {
    expiresAt: Date.now() + OCR_CACHE_TTL_MS,
    result
  });
}

async function runOcrExtractionUncached(inputBuffer: Buffer): Promise<OcrExtractionResult> {
  let processed: PreprocessResult | null = null;
  let workingBuffer: Buffer | null = null;

  try {
    processed = preprocessPngBuffer(inputBuffer);
    workingBuffer = processed.buffer;
    if (!workingBuffer) {
      throw new Error("Preprocessed OCR image buffer is empty.");
    }

    let worker = await getOcrWorker();
    let recognition;
    try {
      recognition = await worker.recognize(workingBuffer);
    } catch {
      await terminateOcrWorker();
      worker = await getOcrWorker();
      recognition = await worker.recognize(workingBuffer);
    }

    const cleanedText = cleanOcrText(recognition?.data?.text || "");
    const confidence =
      typeof recognition?.data?.confidence === "number"
        ? Math.round(recognition.data.confidence)
        : null;

    const alnumMatches = cleanedText.match(/[a-zA-Z0-9]/g) || [];
    if (!cleanedText || alnumMatches.length < 2) {
      return {
        ok: false,
        code: "EMPTY_OCR",
        error:
          "No readable text was found on the captured screen. Ensure text is visible and clearly legible, then try again.",
        confidence
      };
    }

    const lineCount = cleanedText.split("\n").filter((l) => l.trim().length > 0).length;
    return {
      ok: true,
      text: cleanedText,
      confidence,
      lineCount,
      charCount: cleanedText.length,
      invertedForDarkMode: processed.invertedForDarkMode
    };
  } finally {
    workingBuffer = null;
    if (processed) {
      processed.buffer = null;
      processed = null;
    }
  }
}

export async function extractTextFromImageBuffer(
  inputBuffer: Buffer
): Promise<OcrExtractionResult> {
  if (!Buffer.isBuffer(inputBuffer) || inputBuffer.length === 0) {
    throw new Error("No screenshot image data was received for OCR.");
  }

  const hash = hashImageBuffer(inputBuffer);
  const cached = getCachedOcrResult(hash);
  if (cached) return cached;

  const existingPromise = inFlightOcr.get(hash);
  if (existingPromise) return existingPromise;

  const task = runOcrExtractionUncached(inputBuffer)
    .then((result) => {
      setCachedOcrResult(hash, result);
      return result;
    })
    .finally(() => {
      inFlightOcr.delete(hash);
    });

  inFlightOcr.set(hash, task);
  return task;
}

export function buildScreenContextPrompt(
  extractedText: string,
  existingUserText = "",
  options: { imageAttached?: boolean } = {}
): string {
  const imageAttached = Boolean(options.imageAttached);
  const block = [
    "[SYSTEM INSTRUCTION FOR SCREEN CONTENT]",
    "",
    imageAttached
      ? "You are an AI assistant analyzing both the attached screenshot image(s) and content extracted from the user's current screen."
      : "You are an AI assistant analyzing content extracted from the user's current screen.",
    "",
    "The following text was extracted from the currently visible screen using OCR:",
    "",
    "--- EXTRACTED SCREEN CONTENT ---",
    extractedText,
    "--- END OF SCREEN CONTENT ---",
    "",
    imageAttached
      ? "Analyze both the attached screenshot image(s) and the extracted text above together (cross-checking diagrams, code formatting, UI elements, and symbols OCR may miss)."
      : "Analyze the extracted content and understand its structure.",
    "",
    "If it contains a question or multiple-choice question, identify the question and evaluate all available answer options.",
    "",
    "If it contains educational content, understand the topic and answer questions based on the extracted information.",
    "",
    "Do not assume that every extracted screen contains a question. Handle articles, notes, code, presentations, and other content appropriately."
  ].join("\n");

  const trimmedUser = (existingUserText || "").trim();
  if (trimmedUser) {
    return `${block}\n\n[USER QUESTION / INSTRUCTION]\n${trimmedUser}`;
  }
  return block;
}

export const MCQ_FORMAT_ADDENDUM = [
  "",
  "[MULTIPLE-CHOICE & ACCURACY GUIDELINES]",
  "If the extracted screen content contains a multiple-choice question (MCQ):",
  "1. Identify the complete question and every available option.",
  "2. Evaluate each option independently and determine which options are technically or factually correct.",
  "3. Support multiple correct options when the question permits multiple answers; never assume only one option is correct.",
  "4. If the question explicitly asks for a single best answer, select one. If it asks for multiple correct answers, provide all correct options.",
  "5. If the OCR text is incomplete or unclear, explicitly state the uncertainty rather than guessing.",
  "6. Use this exact response format for MCQs (if only one option is correct, display only that option under Correct Answer):",
  "",
  "**Question:** [Identified question]",
  "",
  "**Correct Answer:**",
  "- Option X: [Option text]",
  "",
  "**Explanation:**",
  "[Brief explanation of why these options are correct.]",
  "",
  "**Why other options are incorrect:**",
  "- Y: [Short explanation]",
  "",
  "**Confidence:** High / Medium / Low",
  "",
  "If the extracted content does NOT contain an MCQ, answer normally based on the user's actual question or summarize/help with the content."
].join("\n");

export function enrichScreenPrompt(message: string): string {
  if (!message || typeof message !== "string") return message;
  const hasScreenContext =
    message.includes("[SYSTEM INSTRUCTION FOR SCREEN CONTENT]") ||
    message.includes("--- EXTRACTED SCREEN CONTENT ---");
  if (!hasScreenContext) return message;
  if (message.includes("[MULTIPLE-CHOICE & ACCURACY GUIDELINES]")) return message;
  return `${message.trimEnd()}\n${MCQ_FORMAT_ADDENDUM}`;
}

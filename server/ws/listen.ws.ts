import type { IncomingMessage } from "http";
import type { Duplex } from "stream";
import { WebSocketServer, type WebSocket } from "ws";
import { extractTokenFromRequest, verifyAccessTokenPayload } from "../middleware/auth.middleware";
import {
  createLocalStreamingSession,
  getSpeechEngineInfo,
  transcribePcm16Streaming,
  type LocalStreamingSession
} from "../services/speech.service";
import type { ListenWsServerMessage } from "../../shared/types";
import { incrementUserUsageRepo } from "../db/profile.repo";
import { getUserApiKeysRepo } from "../db/users.repo";
import { logger } from "../utils/logger";

const MAX_UTTERANCE_BYTES = 16000 * 2 * 9.5; // Hard ceiling ~9.5s if rolling not triggered earlier
const FIRST_INTERIM_MIN_BYTES = 16000 * 2 * 0.45; // Fallback pass trigger after 450ms speech
const INTERIM_MIN_STEP_BYTES = 16000 * 2 * 0.35; // Fallback queued update every 350ms new audio
const ROLLING_OVERLAP_BYTES = 16000 * 2 * 0.5; // Retain 500ms overlap on rolling window commits

export function createListenWebSocketHandler() {
  const wss = new WebSocketServer({ noServer: true });

  wss.on("error", (err) => {
    logger.warn("Listen WebSocketServer error", {
      error: err instanceof Error ? err.message : String(err)
    });
  });

  wss.on("connection", async (clientWs: WebSocket, req: IncomingMessage) => {
    let closed = false;
    let activeInterimAbort: AbortController | null = null;
    let localStream: LocalStreamingSession | null = null;
    let pendingLocalStream: LocalStreamingSession | null = null;
    let utteranceChunks: Buffer[] = [];
    let pingInterval: NodeJS.Timeout | null = null;

    let pendingUsageBytes = 0;
    const flushUsageSeconds = () => {
      if (pendingUsageBytes <= 0 || !wsUser?.userId) return;
      const bytesToFlush = pendingUsageBytes;
      pendingUsageBytes = 0;
      const seconds = Math.round((bytesToFlush / 32000) * 100) / 100;
      if (seconds > 0) {
        void incrementUserUsageRepo(wsUser.userId, { listenSeconds: seconds }).catch(() => {});
      }
    };

    const cleanupConnection = () => {
      if (closed) return;
      closed = true;
      flushUsageSeconds();
      utteranceChunks = [];
      if (pingInterval) {
        clearInterval(pingInterval);
        pingInterval = null;
      }
      if (activeInterimAbort) {
        try {
          activeInterimAbort.abort();
        } catch {}
        activeInterimAbort = null;
      }
      localStream = null;
      pendingLocalStream = null;
    };

    clientWs.on("close", cleanupConnection);
    clientWs.on("error", (err) => {
      logger.warn("Listen client WebSocket error", {
        error: err instanceof Error ? err.message : String(err)
      });
      cleanupConnection();
    });

    let wsToken: string | null = null;
    try {
      const reqUrl = new URL(req.url || "/ws/listen", "http://localhost");
      wsToken = reqUrl.searchParams.get("token");
    } catch {}
    let wsUser = verifyAccessTokenPayload(wsToken);
    if (!wsUser) {
      // Fallback to Bearer header or HttpOnly access cookie when query token is absent or expired
      const headerOrCookieToken = extractTokenFromRequest(req);
      if (headerOrCookieToken && headerOrCookieToken !== wsToken) {
        wsUser = verifyAccessTokenPayload(headerOrCookieToken);
      }
    }

    if (!wsUser) {
      try {
        clientWs.send(
          JSON.stringify({
            type: "error",
            error: "Please sign in to use Listen."
          } satisfies ListenWsServerMessage)
        );
        clientWs.close(1008, "Unauthorized");
      } catch {}
      cleanupConnection();
      return;
    }

    let localQueue: Promise<void> = Promise.resolve();

    let utteranceBytes = 0;
    let lastInterimBytes = 0;
    let interimBusy = false;
    let pendingInterim = false;
    let seqCounter = 0;
    let lastInterimTextForSeq = "";
    let hasRollingContext = false;

    const streamingBootPromise = createLocalStreamingSession()
      .then((session) => {
        if (closed) return null;
        if (!localStream && utteranceChunks.length === 0) {
          localStream = session;
        } else {
          pendingLocalStream = session;
        }
        return session;
      })
      .catch((err) => {
        logger.warn("Streaming Zipformer unavailable for WS session, using Moonshine streaming", {
          error: err instanceof Error ? err.message : String(err)
        });
        return null;
      });

    // Wait briefly so warm in-memory Zipformer attaches immediately before ready handshake
    await Promise.race([
      streamingBootPromise,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 120))
    ]);

    if (closed) return;

    pingInterval = setInterval(() => {
      if (closed || clientWs.readyState !== 1) return;
      try {
        clientWs.ping();
      } catch {}
    }, 15000);
    pingInterval.unref?.();

    const safeSend = (payload: ListenWsServerMessage) => {
      if (closed || clientWs.readyState !== 1) return;
      try {
        clientWs.send(JSON.stringify(payload));
      } catch {}
    };

    safeSend({ type: "ready", ...getSpeechEngineInfo() });

    let cachedFallbackGeminiKey: string | null | undefined;
    const resolveFallbackGeminiApiKey = async (): Promise<string | null> => {
      if (cachedFallbackGeminiKey !== undefined) return cachedFallbackGeminiKey;
      if (!wsUser?.userId) {
        cachedFallbackGeminiKey = null;
        return null;
      }
      cachedFallbackGeminiKey = await getUserApiKeysRepo(wsUser.userId)
        .then((keys) => keys?.gemini?.trim() || null)
        .catch(() => null);
      return cachedFallbackGeminiKey;
    };

    const runMoonshineInterimPass = () => {
      if (closed || utteranceChunks.length === 0) return;
      if (interimBusy) {
        pendingInterim = true;
        return;
      }

      interimBusy = true;
      pendingInterim = false;
      lastInterimBytes = utteranceBytes;
      const targetSeq = seqCounter;
      const snapshot = Buffer.concat(utteranceChunks);
      const abortCtrl = new AbortController();
      activeInterimAbort = abortCtrl;

      transcribePcm16Streaming(snapshot, {
        signal: abortCtrl.signal,
        resolveFallbackGeminiApiKey,
        onPartialText: (partial) => {
          if (closed || abortCtrl.signal.aborted || targetSeq !== seqCounter) return;
          if (partial && partial !== lastInterimTextForSeq) {
            lastInterimTextForSeq = partial;
            safeSend({
              type: "interim",
              text: partial,
              seq: targetSeq
            });
          }
        }
      })
        .then((result) => {
          if (
            !closed &&
            !abortCtrl.signal.aborted &&
            targetSeq === seqCounter &&
            result?.text &&
            result.text !== lastInterimTextForSeq
          ) {
            lastInterimTextForSeq = result.text;
            safeSend({
              type: "interim",
              text: result.text,
              seq: targetSeq,
              durationMs: result.durationMs
            });
          }
        })
        .catch(() => {})
        .finally(() => {
          if (activeInterimAbort === abortCtrl) {
            activeInterimAbort = null;
          }
          interimBusy = false;
          if (
            pendingInterim &&
            !closed &&
            utteranceChunks.length > 0 &&
            targetSeq === seqCounter &&
            utteranceBytes - lastInterimBytes >= 3200
          ) {
            pendingInterim = false;
            runMoonshineInterimPass();
          }
        });
    };

    const flushUtterance = (isRolling = false) => {
      if (!utteranceChunks.length) return;
      const merged = Buffer.concat(utteranceChunks);

      if (activeInterimAbort) {
        try {
          activeInterimAbort.abort();
        } catch {}
        activeInterimAbort = null;
      }

      let zipformerFallbackDraft = "";
      if (localStream) {
        try {
          const finished = isRolling
            ? localStream.pushPcm16(Buffer.alloc(0), { capitalizeStart: !hasRollingContext })
            : localStream.finish({ capitalizeStart: !hasRollingContext });
          zipformerFallbackDraft = finished.text || lastInterimTextForSeq;
          if (isRolling) {
            localStream.reset();
          }
        } catch {
          zipformerFallbackDraft = lastInterimTextForSeq;
        }
      } else {
        zipformerFallbackDraft = lastInterimTextForSeq;
      }

      if (isRolling) {
        const overlapStart = Math.max(0, merged.length - ROLLING_OVERLAP_BYTES);
        const tailOverlap = Buffer.from(merged.subarray(overlapStart));
        utteranceChunks = tailOverlap.length > 0 ? [tailOverlap] : [];
        utteranceBytes = tailOverlap.length;
        hasRollingContext = true;
        if (localStream && tailOverlap.length > 0) {
          try {
            localStream.pushPcm16(tailOverlap, { capitalizeStart: false });
          } catch {}
        }
      } else {
        utteranceChunks = [];
        utteranceBytes = 0;
        hasRollingContext = false;
        if (!localStream && pendingLocalStream) {
          localStream = pendingLocalStream;
          pendingLocalStream = null;
        }
      }

      lastInterimBytes = 0;
      pendingInterim = false;
      const currentSeq = seqCounter++;
      lastInterimTextForSeq = "";

      localQueue = localQueue
        .then(async () => {
          if (closed) return;
          let lastFinalPartial = "";
          const result = await transcribePcm16Streaming(merged, {
            resolveFallbackGeminiApiKey,
            onPartialText: localStream
              ? undefined
              : (partial) => {
                  if (closed || !partial || partial === lastFinalPartial) return;
                  lastFinalPartial = partial;
                  safeSend({
                    type: "interim",
                    text: partial,
                    seq: currentSeq
                  });
                }
          });
          if (closed) return;
          const finalText = (result?.text || zipformerFallbackDraft || "").trim();
          if (finalText) {
            if (wsUser?.userId) {
              void incrementUserUsageRepo(wsUser.userId, { audioTranscriptions: 1 }).catch(() => {});
            }
            safeSend({
              type: "transcript",
              text: finalText,
              engine: result?.engine || (localStream ? "local-streaming" : "local-moonshine"),
              durationMs: result?.durationMs,
              seq: currentSeq
            });
          }
        })
        .catch((err) => {
          if (zipformerFallbackDraft && !closed) {
            safeSend({
              type: "transcript",
              text: zipformerFallbackDraft,
              engine: "local-streaming",
              seq: currentSeq
            });
            return;
          }
          safeSend({
            type: "error",
            error: err instanceof Error ? err.message : "Transcription failed."
          });
        });
    };

    clientWs.on("message", (data, isBinary) => {
      if (closed) return;

      if (!isBinary) {
        let msg: { type?: string; ts?: number; rolling?: boolean } | null = null;
        try {
          msg = JSON.parse(data.toString("utf8")) as {
            type?: string;
            ts?: number;
            rolling?: boolean;
          };
        } catch {}

        if (msg?.type === "ping") {
          safeSend({ type: "pong", ts: msg.ts || Date.now() });
          return;
        }

        if (msg?.type === "utterance_end") {
          flushUsageSeconds();
          flushUtterance(Boolean(msg.rolling));
          return;
        }

        if (msg?.type === "stop") {
          flushUsageSeconds();
          flushUtterance(false);
          localQueue.finally(() => {
            safeSend({ type: "stopped" });
          });
        }
        return;
      }

      const pcmBuffer = Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer);
      pendingUsageBytes += pcmBuffer.length;

      // Backward-compatible detection: large single buffer (>= 1.4s from legacy chunk sender)
      if (utteranceChunks.length === 0 && pcmBuffer.length >= 16000 * 2 * 1.4) {
        const legacySeq = seqCounter++;
        localQueue = localQueue
          .then(async () => {
            if (closed) return;
            const result = await transcribePcm16Streaming(pcmBuffer, {
              resolveFallbackGeminiApiKey,
              onPartialText: (partial) => {
                if (!closed && partial) {
                  safeSend({ type: "interim", text: partial, seq: legacySeq });
                }
              }
            });
            if (result?.text) {
              if (wsUser?.userId) {
                void incrementUserUsageRepo(wsUser.userId, { audioTranscriptions: 1 }).catch(() => {});
              }
              safeSend({
                type: "transcript",
                text: result.text,
                engine: result.engine,
                durationMs: result.durationMs,
                seq: legacySeq
              });
            }
          })
          .catch((err) => {
            safeSend({
              type: "error",
              error: err instanceof Error ? err.message : "Transcription failed."
            });
          });
        return;
      }

      if (!localStream && pendingLocalStream && utteranceChunks.length === 0) {
        localStream = pendingLocalStream;
        pendingLocalStream = null;
      }

      utteranceChunks.push(pcmBuffer);
      utteranceBytes += pcmBuffer.length;

      // Stage 1: Instant word-by-word streaming via Sherpa-ONNX Zipformer (~12ms/chunk)
      if (localStream) {
        try {
          const streamOut = localStream.pushPcm16(pcmBuffer, {
            capitalizeStart: !hasRollingContext
          });
          if (streamOut.text && streamOut.text !== lastInterimTextForSeq) {
            lastInterimTextForSeq = streamOut.text;
            safeSend({
              type: "interim",
              text: streamOut.text,
              seq: seqCounter
            });
          }
        } catch {}
      } else {
        // Fallback when Zipformer is warming up: fast Moonshine interim passes
        if (lastInterimBytes === 0 && utteranceBytes >= FIRST_INTERIM_MIN_BYTES) {
          runMoonshineInterimPass();
        } else if (lastInterimBytes > 0 && utteranceBytes - lastInterimBytes >= INTERIM_MIN_STEP_BYTES) {
          runMoonshineInterimPass();
        }
      }

      if (utteranceBytes >= MAX_UTTERANCE_BYTES) {
        flushUtterance(true);
      }
    });
  });

  return {
    wss,
    handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit("connection", ws, req);
      });
    },
    closeAll() {
      for (const client of wss.clients) {
        try {
          client.close(1001, "Server shutting down");
        } catch {}
      }
      wss.close();
    }
  };
}

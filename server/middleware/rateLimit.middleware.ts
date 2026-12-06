import rateLimit from "express-rate-limit";
import { getConfig } from "../config/env";

const isTest = getConfig().nodeEnv === "test";

export const generalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: isTest ? 5000 : 180,
  skip: (req) => req.path === "/health" || req.path === "/ready",
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { ok: false, code: "RATE_LIMIT", error: "Too many requests. Please slow down briefly." }
});

export const authEndpointLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 2000 : 35,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    ok: false,
    code: "AUTH_RATE_LIMIT",
    error: "Too many authentication attempts. Please wait a few minutes and try again."
  }
});

export const aiStreamLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: isTest ? 1000 : 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    ok: false,
    code: "AI_RATE_LIMIT",
    error: "Too many AI requests per minute. Please wait a few seconds."
  }
});

export const ocrLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: isTest ? 1000 : 25,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    ok: false,
    code: "OCR_RATE_LIMIT",
    error: "Too many OCR captures per minute. Please wait a moment."
  }
});

export const contactSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 2000 : 12,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    ok: false,
    code: "CONTACT_RATE_LIMIT",
    error: "Too many support inquiries sent recently. Please wait a few minutes before submitting another."
  }
});

export const homeAssistantLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: isTest ? 1000 : 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    ok: false,
    code: "ASSISTANT_RATE_LIMIT",
    error: "Too many assistant questions sent right now. Please pause briefly and try again."
  }
});

export const reviewSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 2000 : 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    ok: false,
    code: "REVIEW_RATE_LIMIT",
    error: "Too many review submissions recently. Please wait a few minutes before submitting another."
  }
});



import test from "node:test";
import assert from "node:assert/strict";
import {
  LOCAL_BACKEND_URL,
  PRODUCTION_BACKEND_URL,
  apiUrl,
  normalizeBackendBaseUrl,
  resolveBackendBaseUrl,
  resolveFallbackBackendBaseUrl,
  wsUrl
} from "./backend-url";

test("normalizeBackendBaseUrl trims trailing slashes and ignores empty values", () => {
  assert.equal(normalizeBackendBaseUrl(""), "");
  assert.equal(normalizeBackendBaseUrl("   "), "");
  assert.equal(
    normalizeBackendBaseUrl("https://quickroundai.onrender.com/"),
    "https://quickroundai.onrender.com"
  );
  assert.equal(
    normalizeBackendBaseUrl("http://localhost:3000///"),
    "http://localhost:3000"
  );
});

test("resolveFallbackBackendBaseUrl connects Vercel frontend to Render and local ports cleanly", () => {
  assert.equal(
    resolveFallbackBackendBaseUrl({
      protocol: "https:",
      host: "asleai-3.vercel.app",
      hostname: "asleai-3.vercel.app",
      port: ""
    }),
    PRODUCTION_BACKEND_URL
  );
  assert.equal(
    resolveFallbackBackendBaseUrl({
      protocol: "https:",
      host: "asleai-3-git-main.vercel.app"
    }),
    PRODUCTION_BACKEND_URL
  );
  assert.equal(
    resolveFallbackBackendBaseUrl({
      protocol: "http:",
      host: "localhost:3001",
      hostname: "localhost",
      port: "3001"
    }),
    LOCAL_BACKEND_URL
  );
  assert.equal(
    resolveFallbackBackendBaseUrl({
      protocol: "http:",
      host: "localhost:3000",
      hostname: "localhost",
      port: "3000"
    }),
    ""
  );
  assert.equal(
    resolveFallbackBackendBaseUrl({
      protocol: "https:",
      host: "ais-dev-example.asia-southeast1.run.app"
    }),
    ""
  );
});

test("resolveBackendBaseUrl honors explicit overrides and falls back when env is unset", () => {
  assert.equal(
    resolveBackendBaseUrl({
      overrideBaseUrl: "https://custom-api.example.com/"
    }),
    "https://custom-api.example.com"
  );
  assert.equal(
    resolveBackendBaseUrl({
      overrideBaseUrl: ""
    }),
    ""
  );
  assert.equal(
    resolveBackendBaseUrl({
      windowLocation: { protocol: "https:", host: "asleai-3.vercel.app" }
    }),
    PRODUCTION_BACKEND_URL
  );
});

test("apiUrl resolves relative paths cross-origin when backend URL is configured and same-origin otherwise", () => {
  assert.equal(apiUrl("/api/pricing", ""), "/api/pricing");
  assert.equal(
    apiUrl("/api/pricing", "https://quickroundai.onrender.com/"),
    "https://quickroundai.onrender.com/api/pricing"
  );
  assert.equal(
    apiUrl("api/auth/me", "https://quickroundai.onrender.com"),
    "https://quickroundai.onrender.com/api/auth/me"
  );
  assert.equal(
    apiUrl("https://other.example.com/health", "https://quickroundai.onrender.com"),
    "https://other.example.com/health"
  );
});

test("wsUrl maps http/https backend URLs to ws/wss and falls back to Render/Vercel or windowLocation", () => {
  assert.equal(
    wsUrl("/ws/listen?token=abc", {
      overrideBaseUrl: "https://quickroundai.onrender.com/"
    }),
    "wss://quickroundai.onrender.com/ws/listen?token=abc"
  );
  assert.equal(
    wsUrl("/ws/listen?token=abc", {
      overrideBaseUrl: "http://127.0.0.1:3000"
    }),
    "ws://127.0.0.1:3000/ws/listen?token=abc"
  );
  assert.equal(
    wsUrl("/ws/listen?token=abc", {
      windowLocation: { protocol: "https:", host: "asleai-3.vercel.app" }
    }),
    "wss://quickroundai.onrender.com/ws/listen?token=abc"
  );
  assert.equal(
    wsUrl("/ws/listen?token=abc", {
      overrideBaseUrl: "",
      windowLocation: { protocol: "http:", host: "localhost:3000" }
    }),
    "ws://localhost:3000/ws/listen?token=abc"
  );
});

import test from "node:test";
import assert from "node:assert/strict";
import { apiUrl, normalizeBackendBaseUrl, wsUrl } from "./backend-url";

test("normalizeBackendBaseUrl trims trailing slashes and ignores empty values", () => {
  assert.equal(normalizeBackendBaseUrl(""), "");
  assert.equal(normalizeBackendBaseUrl("   "), "");
  assert.equal(
    normalizeBackendBaseUrl("https://quickround-api.onrender.com/"),
    "https://quickround-api.onrender.com"
  );
  assert.equal(
    normalizeBackendBaseUrl("http://localhost:4000///"),
    "http://localhost:4000"
  );
});

test("apiUrl resolves relative paths cross-origin when backend URL is configured and same-origin otherwise", () => {
  assert.equal(apiUrl("/api/pricing", ""), "/api/pricing");
  assert.equal(
    apiUrl("/api/pricing", "https://quickround-api.onrender.com/"),
    "https://quickround-api.onrender.com/api/pricing"
  );
  assert.equal(
    apiUrl("api/auth/me", "https://quickround-api.onrender.com"),
    "https://quickround-api.onrender.com/api/auth/me"
  );
  assert.equal(
    apiUrl("https://other.example.com/health", "https://quickround-api.onrender.com"),
    "https://other.example.com/health"
  );
});

test("wsUrl maps http/https backend URLs to ws/wss and falls back to windowLocation", () => {
  assert.equal(
    wsUrl("/ws/listen?token=abc", {
      overrideBaseUrl: "https://quickround-api.onrender.com/"
    }),
    "wss://quickround-api.onrender.com/ws/listen?token=abc"
  );
  assert.equal(
    wsUrl("/ws/listen?token=abc", {
      overrideBaseUrl: "http://127.0.0.1:4000"
    }),
    "ws://127.0.0.1:4000/ws/listen?token=abc"
  );
  assert.equal(
    wsUrl("/ws/listen?token=abc", {
      overrideBaseUrl: "",
      windowLocation: { protocol: "https:", host: "quickround.vercel.app" }
    }),
    "wss://quickround.vercel.app/ws/listen?token=abc"
  );
  assert.equal(
    wsUrl("/ws/listen?token=abc", {
      overrideBaseUrl: "",
      windowLocation: { protocol: "http:", host: "localhost:3000" }
    }),
    "ws://localhost:3000/ws/listen?token=abc"
  );
});

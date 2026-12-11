import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_ALLOWED_CORS_ORIGINS,
  isAllowedCorsOrigin,
  parseAllowedCorsOrigins
} from "./security.middleware";

test("parseAllowedCorsOrigins always includes Vercel production and local fallback origins array", () => {
  const defaultsOnly = parseAllowedCorsOrigins("", "");
  assert.ok(Array.isArray(defaultsOnly));
  for (const origin of DEFAULT_ALLOWED_CORS_ORIGINS) {
    assert.ok(defaultsOnly.includes(origin));
  }
  assert.ok(defaultsOnly.includes("https://asleai-3.vercel.app"));
  assert.ok(defaultsOnly.includes("http://localhost:3000"));
  assert.ok(defaultsOnly.includes("http://127.0.0.1:3000"));
});

test("parseAllowedCorsOrigins merges CSV and JSON-array CORS_ORIGIN values alongside defaults", () => {
  const fromCsv = parseAllowedCorsOrigins(
    "https://staging.example.com/, https://asleai-3.vercel.app/",
    "https://asleai-3.vercel.app"
  );
  assert.ok(fromCsv?.includes("https://asleai-3.vercel.app"));
  assert.ok(fromCsv?.includes("http://localhost:3000"));
  assert.ok(fromCsv?.includes("https://staging.example.com"));

  const fromJson = parseAllowedCorsOrigins(
    '["https://custom.example.com", "http://localhost:3000"]',
    ""
  );
  assert.ok(fromJson?.includes("https://custom.example.com"));
  assert.ok(fromJson?.includes("https://asleai-3.vercel.app"));
  assert.ok(fromJson?.includes("http://localhost:3000"));

  const fromQuoted = parseAllowedCorsOrigins('"https://quoted.example.com/"', "");
  assert.ok(fromQuoted?.includes("https://quoted.example.com"));

  assert.equal(parseAllowedCorsOrigins("*", ""), null);
});

test("isAllowedCorsOrigin allows Vercel, local fallbacks, and same-origin requests while blocking third-party sites", () => {
  const allowed = parseAllowedCorsOrigins("https://asleai-3.vercel.app", "");
  assert.equal(isAllowedCorsOrigin("https://asleai-3.vercel.app", allowed), true);
  assert.equal(isAllowedCorsOrigin("https://asleai-3-git-main-team.vercel.app", allowed), true);
  assert.equal(
    isAllowedCorsOrigin("https://ais-pre-7psttg3hor7une7xkr3vte-621274611024.asia-southeast1.run.app", allowed),
    true
  );
  assert.equal(isAllowedCorsOrigin("https://evil-other-site.vercel.app", allowed), false);
  assert.equal(isAllowedCorsOrigin("http://localhost:3000", allowed), true);
  assert.equal(isAllowedCorsOrigin("http://127.0.0.1:3000", allowed), true);
  assert.equal(isAllowedCorsOrigin("http://localhost:3001", allowed), true);
  assert.equal(
    isAllowedCorsOrigin(
      "https://ais-dev-example.asia-southeast1.run.app",
      allowed,
      "ais-dev-example.asia-southeast1.run.app"
    ),
    true
  );
  assert.equal(isAllowedCorsOrigin("https://untrusted-site.example.com", allowed), false);
});

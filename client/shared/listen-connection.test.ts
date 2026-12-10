import test from "node:test";
import assert from "node:assert/strict";
import {
  getWsReconnectDelayMs,
  hasLiveMediaTrack,
  isJwtExpiredOrExpiringSoon,
  parseJwtExpiryMs
} from "./listen-connection";

function makeUnsignedJwt(payload: Record<string, unknown>): string {
  const b64 = (obj: Record<string, unknown>) =>
    Buffer.from(JSON.stringify(obj), "utf8").toString("base64url");
  return `${b64({ alg: "HS256", typ: "JWT" })}.${b64(payload)}.sig`;
}

test("parseJwtExpiryMs extracts millisecond timestamp and rejects malformed tokens", () => {
  const token = makeUnsignedJwt({ sub: "123", exp: 1_800_000_000 });
  assert.equal(parseJwtExpiryMs(token), 1_800_000_000_000);
  assert.equal(parseJwtExpiryMs("not-a-jwt"), null);
  assert.equal(parseJwtExpiryMs(""), null);
});

test("isJwtExpiredOrExpiringSoon detects missing, expired, and near-expiry tokens", () => {
  const now = 1_750_000_000_000;
  const expired = makeUnsignedJwt({ exp: Math.floor((now - 10_000) / 1000) });
  const soon = makeUnsignedJwt({ exp: Math.floor((now + 30_000) / 1000) });
  const fresh = makeUnsignedJwt({ exp: Math.floor((now + 3_600_000) / 1000) });

  assert.equal(isJwtExpiredOrExpiringSoon("", now), true);
  assert.equal(isJwtExpiredOrExpiringSoon(expired, now), true);
  assert.equal(isJwtExpiredOrExpiringSoon(soon, now), true);
  assert.equal(isJwtExpiredOrExpiringSoon(fresh, now), false);
});

test("getWsReconnectDelayMs returns capped exponential backoff", () => {
  assert.equal(getWsReconnectDelayMs(0), 400);
  assert.equal(getWsReconnectDelayMs(1), 1000);
  assert.equal(getWsReconnectDelayMs(2), 2200);
  assert.equal(getWsReconnectDelayMs(10), 2200);
});

test("hasLiveMediaTrack accurately detects active live tracks", () => {
  assert.equal(hasLiveMediaTrack(null), false);
  assert.equal(hasLiveMediaTrack([]), false);
  assert.equal(hasLiveMediaTrack([{ readyState: "ended" }]), false);
  assert.equal(hasLiveMediaTrack([{ readyState: "ended" }, { readyState: "live" }]), true);
});

import assert from "node:assert/strict";
import test from "node:test";
import probe from "./server-probe.js";

const { isHealthStatusAcceptable, isManagedByDevRunner, probeServerWithRetries } = probe;

test("isHealthStatusAcceptable accepts 2xx-4xx and 503 degraded health responses", () => {
  assert.equal(isHealthStatusAcceptable(200), true);
  assert.equal(isHealthStatusAcceptable(404), true);
  assert.equal(isHealthStatusAcceptable(503), true);
  assert.equal(isHealthStatusAcceptable(500), false);
  assert.equal(isHealthStatusAcceptable(0), false);
});

test("isManagedByDevRunner detects QR_DEV_RUNNER=1", () => {
  assert.equal(isManagedByDevRunner({ QR_DEV_RUNNER: "1" }), true);
  assert.equal(isManagedByDevRunner({ QR_DEV_RUNNER: "0" }), false);
  assert.equal(isManagedByDevRunner({}), false);
});

test("probeServerWithRetries retries transient false/throws before failing", async () => {
  let calls = 0;
  const ok = await probeServerWithRetries(
    async () => {
      calls += 1;
      return calls >= 3;
    },
    { attempts: 4, delayMs: 0, sleep: async () => {} }
  );
  assert.equal(ok, true);
  assert.equal(calls, 3);

  const never = await probeServerWithRetries(async () => false, {
    attempts: 2,
    delayMs: 0,
    sleep: async () => {}
  });
  assert.equal(never, false);
});

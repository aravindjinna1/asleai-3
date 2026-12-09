import assert from "node:assert/strict";
import test from "node:test";
import { resolveServerPort } from "./env";

test("resolveServerPort honors Cloud Run PORT=8080 in production", () => {
  assert.equal(resolveServerPort("production", { PORT: "8080" }), 8080);
  assert.equal(resolveServerPort("production", { PORT: "4123" }), 4123);
  assert.equal(resolveServerPort("production", { APP_PORT: "5050", PORT: "8080" }), 5050);
  assert.equal(resolveServerPort("production", {}), 3000);
});

test("resolveServerPort keeps dev preview on 3000 when container sets PORT=8080", () => {
  assert.equal(resolveServerPort("development", { PORT: "8080" }), 3000);
  assert.equal(resolveServerPort("development", { PORT: "3100" }), 3100);
  assert.equal(resolveServerPort("development", { APP_PORT: "3200", PORT: "8080" }), 3200);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSafeReceipt,
  classifyRazorpayApiError,
  computeRazorpaySignature,
  validateOrderAmountPaise,
  verifyRazorpaySignature
} from "./razorpay.helpers";

test("computeRazorpaySignature and verifyRazorpaySignature validate HMAC-SHA256 accurately", () => {
  const secret = "test_secret_key_for_unit_spec";
  const orderId = "order_ABC123xyz";
  const paymentId = "pay_DEF456uvw";
  const sig = computeRazorpaySignature(orderId, paymentId, secret);

  assert.equal(sig.length, 64);
  assert.equal(
    verifyRazorpaySignature({
      orderId,
      paymentId,
      signature: sig,
      keySecret: secret
    }),
    true
  );

  assert.equal(
    verifyRazorpaySignature({
      orderId: "order_TAMPERED",
      paymentId,
      signature: sig,
      keySecret: secret
    }),
    false
  );

  assert.equal(
    verifyRazorpaySignature({
      orderId,
      paymentId: "pay_TAMPERED",
      signature: sig,
      keySecret: secret
    }),
    false
  );

  assert.equal(
    verifyRazorpaySignature({
      orderId,
      paymentId,
      signature: "not_hex_string",
      keySecret: secret
    }),
    false
  );

  assert.equal(
    verifyRazorpaySignature({
      orderId,
      paymentId,
      signature: sig,
      keySecret: ""
    }),
    false
  );
});

test("validateOrderAmountPaise rejects amounts below 100 paise and non-integers", () => {
  assert.equal(validateOrderAmountPaise(99).valid, false);
  assert.equal(validateOrderAmountPaise(0).valid, false);
  assert.equal(validateOrderAmountPaise(-100).valid, false);
  assert.equal(validateOrderAmountPaise(150.5).valid, false);

  const ok = validateOrderAmountPaise(9900);
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.amountPaise, 9900);
  }
});

test("buildSafeReceipt enforces <= 40 alphanumeric characters", () => {
  const custom = buildSafeReceipt("rec!!_1234567890_ABCDEFGHIJKLMNOPQRSTUVWXYZ_EXTRA");
  assert.ok(custom.length <= 40);
  assert.match(custom, /^[a-zA-Z0-9_-]+$/);

  const generated = buildSafeReceipt();
  assert.ok(generated.startsWith("qr_"));
  assert.ok(generated.length <= 40);
});

test("classifyRazorpayApiError maps 401 authentication errors vs 500 upstream failures", () => {
  const authErr = classifyRazorpayApiError({
    statusCode: 401,
    error: { code: "BAD_REQUEST_ERROR", description: "Authentication failed" }
  });
  assert.equal(authErr.statusCode, 401);
  assert.equal(authErr.code, "RAZORPAY_AUTH_FAILED");

  const apiErr = classifyRazorpayApiError({
    statusCode: 502,
    error: { code: "SERVER_ERROR", description: "Gateway timeout" }
  });
  assert.equal(apiErr.statusCode, 500);
});

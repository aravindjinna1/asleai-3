import { ObjectId } from "mongodb";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApiApp } from "../server/app";
import { getRazorpayCredentials } from "../server/config/env";
import { ensurePricingCardsSeeded } from "../server/db/admin.repo";
import { closeDatabase, connectToDatabase, getCollections } from "../server/db/client";
import { computeRazorpaySignature } from "../server/services/razorpay.helpers";
import {
  createRazorpayOrderService,
  type RazorpayClientLike
} from "../server/services/razorpay.service";

const app = createApiApp();
const testCustomerEmail = `rzp_cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@example.com`;
const createdOrderIds: string[] = [];
const createdTransactionIds: string[] = [];
let customerToken = "";
let customerUserId = "";

describe("Razorpay Standard Checkout & Pricing Plan Integration", () => {
  beforeAll(async () => {
    await connectToDatabase();
    await ensurePricingCardsSeeded();

    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        fullName: "Razorpay Test User",
        email: testCustomerEmail,
        password: "StrongPassword123",
        rememberMe: true
      });
    expect(regRes.status).toBe(201);
    customerToken = regRes.body.token;
    customerUserId = regRes.body.user.id;
  });

  afterAll(async () => {
    try {
      const { users, refreshTokens, paymentOrders, payments, subscriptions, webhookLogs, adminActivity } =
        await getCollections();
      if (createdOrderIds.length > 0) {
        await paymentOrders.deleteMany({ razorpayOrderId: { $in: createdOrderIds } });
      }
      if (createdTransactionIds.length > 0) {
        await payments.deleteMany({ transactionId: { $in: createdTransactionIds } });
      }
      if (customerUserId) {
        await subscriptions.deleteMany({ userId: { $in: [customerUserId, testCustomerEmail] } });
        await payments.deleteMany({ userId: { $in: [customerUserId, testCustomerEmail] } });
        const oid = ObjectId.isValid(customerUserId) ? new ObjectId(customerUserId) : customerUserId;
        await refreshTokens.deleteMany({ userId: { $in: [oid, customerUserId] } });
        await users.deleteOne({ _id: oid });
      }
      await adminActivity.deleteMany({ actorEmail: testCustomerEmail });
      await webhookLogs.deleteMany({
        message: { $regex: `${testCustomerEmail}|pay_tampered_123` }
      });
    } finally {
      await closeDatabase();
    }
  });

  it("exposes public payment config with keyId and never leaks keySecret", async () => {
    const res = await request(app).get("/api/payments/config");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.enabled).toBe(true);
    expect(typeof res.body.keyId).toBe("string");
    expect(res.body.keyId.startsWith("rzp_")).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain(getRazorpayCredentials().keySecret);
  });

  it("rejects create-order with amount < 100 paise and Free Trial plan", async () => {
    const lowRes = await request(app)
      .post("/api/create-order")
      .send({ amount: 50, currency: "INR", receipt: "low_amt_test" });
    expect(lowRes.status).toBe(400);

    const trialRes = await request(app)
      .post("/api/create-order")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ planId: "trial", billingCycle: "monthly", months: 1 });
    expect(trialRes.status).toBe(400);
  });

  it("maps Razorpay SDK 401 authentication failure and 500 API failures cleanly", async () => {
    const mockAuthFailClient: RazorpayClientLike = {
      orders: {
        async create() {
          throw { statusCode: 401, error: { code: "BAD_REQUEST_ERROR", description: "Authentication failed" } };
        }
      }
    };

    await expect(
      createRazorpayOrderService({ amount: 9900, currency: "INR" }, null, mockAuthFailClient)
    ).rejects.toMatchObject({ status: 401, code: "RAZORPAY_AUTH_FAILED" });

    const mockApiFailClient: RazorpayClientLike = {
      orders: {
        async create() {
          throw { statusCode: 502, error: { code: "GATEWAY_ERROR", description: "Razorpay upstream error" } };
        }
      }
    };

    await expect(
      createRazorpayOrderService({ amount: 9900, currency: "INR" }, null, mockApiFailClient)
    ).rejects.toMatchObject({ status: 500 });
  });

  it("creates a real Razorpay order connected to MongoDB pro plan pricing and verifies HMAC-SHA256 payment signature", async () => {
    const { pricingCards, paymentOrders, payments, subscriptions } = await getCollections();
    const proCard = (await pricingCards.findOne({ id: "pro" })) as { launchInr?: number } | null;
    expect(proCard).toBeTruthy();
    const expectedPaise = Math.round(Number(proCard?.launchInr ?? 99) * 100);

    const orderRes = await request(app)
      .post("/api/create-order")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        planId: "pro",
        billingCycle: "monthly",
        months: 1
      });

    expect(orderRes.status).toBe(200);
    expect(orderRes.body.ok).toBe(true);
    expect(typeof orderRes.body.order_id).toBe("string");
    expect(orderRes.body.order_id.startsWith("order_")).toBe(true);
    expect(orderRes.body.amount).toBe(expectedPaise);
    expect(orderRes.body.currency).toBe("INR");
    expect(orderRes.body.planId).toBe("pro");

    const orderId = orderRes.body.order_id as string;
    createdOrderIds.push(orderId);

    // 1. Missing fields -> 400
    const missingRes = await request(app)
      .post("/api/verify-payment")
      .send({ razorpay_order_id: orderId });
    expect(missingRes.status).toBe(400);

    // 2. Signature mismatch -> 400 and order MUST NOT be marked paid
    const badSigRes = await request(app)
      .post("/api/verify-payment")
      .send({
        razorpay_order_id: orderId,
        razorpay_payment_id: "pay_tampered_123",
        razorpay_signature: "0".repeat(64)
      });
    expect(badSigRes.status).toBe(400);

    const stillCreated = await paymentOrders.findOne({ razorpayOrderId: orderId });
    expect(stillCreated?.status).toBe("created");
    const unpaidRecord = await payments.findOne({ transactionId: "pay_tampered_123" });
    expect(unpaidRecord).toBeNull();

    // 3. Valid HMAC-SHA256 signature -> 200 & activates payment + subscription in MongoDB
    const paymentId = `pay_vitest_${Date.now()}`;
    createdTransactionIds.push(paymentId);
    const validSignature = computeRazorpaySignature(
      orderId,
      paymentId,
      getRazorpayCredentials().keySecret
    );

    const verifyRes = await request(app)
      .post("/api/verify-payment")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature
      });

    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.ok).toBe(true);
    expect(verifyRes.body.verified).toBe(true);
    expect(verifyRes.body.payment.transactionId).toBe(paymentId);
    expect(verifyRes.body.payment.gateway).toBe("razorpay");
    expect(verifyRes.body.payment.status).toBe("succeeded");
    expect(verifyRes.body.subscription.planId).toBe("pro");
    expect(verifyRes.body.subscription.status).toBe("active");

    const paidOrderDoc = await paymentOrders.findOne({ razorpayOrderId: orderId });
    expect(paidOrderDoc?.status).toBe("paid");
    const savedSubDoc = await subscriptions.findOne({ userId: customerUserId });
    expect(savedSubDoc?.status).toBe("active");

    // 4. Idempotent replay succeeds cleanly without duplicate payment rows
    const replayRes = await request(app)
      .post("/api/verify-payment")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        razorpay_order_id: orderId,
        razorpay_payment_id: paymentId,
        razorpay_signature: validSignature
      });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.verified).toBe(true);
    expect(replayRes.body.alreadyVerified).toBe(true);
  });

  it("activates ₹0 Free Trial cleanly without calling Razorpay paid checkout", async () => {
    const trialRes = await request(app)
      .post("/api/payments/activate-trial")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ planId: "trial" });

    expect(trialRes.status).toBe(200);
    expect(trialRes.body.ok).toBe(true);
    expect(trialRes.body.subscription.status).toBe("trialing");
    expect(trialRes.body.payment.amountInr).toBe(0);
    if (trialRes.body.payment?.transactionId) {
      createdTransactionIds.push(trialRes.body.payment.transactionId);
    }
  });
});

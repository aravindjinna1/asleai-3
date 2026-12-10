import http from "http";
import { ObjectId } from "mongodb";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApiApp } from "../server/app";
import { closeDatabase, connectToDatabase, getCollections } from "../server/db/client";
import { ensurePricingCardsSeeded, getProductConfigRepo } from "../server/db/admin.repo";
import { findUserByEmail, insertUser } from "../server/db/users.repo";
import { signAccessToken } from "../server/services/auth.service";
import { SUPER_ADMIN_EMAIL } from "../client/shared/admin";

const app = createApiApp();
const customerEmail = `vitest_cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@example.com`;
const testPlanId = `vitest_plan_${Date.now()}`;
const testCouponCode = `VTEST${Date.now().toString().slice(-5)}`;
const testReleaseVersion = `9.9.${Math.floor(Math.random() * 900) + 100}`;

let customerToken = "";
let customerUserId = "";
let adminToken = "";
let createdTemporaryAdmin = false;
let createdPaymentId = "";
let createdSubscriptionId = "";
let createdWebhookId = "";
let createdDesktopReleaseId = "";

describe("MongoDB Pricing Cards, Live SSE & Strict Single-Admin Dashboard", () => {
  beforeAll(async () => {
    await connectToDatabase();
    await Promise.all([ensurePricingCardsSeeded(), getProductConfigRepo()]);

    // Ensure regular customer test account
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        fullName: "Vitest Customer",
        email: customerEmail,
        password: "StrongPassword123",
        rememberMe: true
      });
    expect(regRes.status).toBe(201);
    expect(regRes.body.user.isAdmin).toBe(false);
    expect(regRes.body.user.role).toBe("user");
    customerToken = regRes.body.token;
    customerUserId = regRes.body.user.id;

    // Ensure strict admin user record exists for token signing (read-only lookup if already registered)
    let adminUser = await findUserByEmail(SUPER_ADMIN_EMAIL);
    if (!adminUser) {
      const inserted = await insertUser({
        fullName: "Aravind Admin",
        email: SUPER_ADMIN_EMAIL,
        passwordHash: "$2a$10$dummyhashonlyfortesttokenverification000000000000000000"
      });
      createdTemporaryAdmin = true;
      adminToken = signAccessToken(inserted, false);
    } else {
      adminToken = signAccessToken(
        { id: String(adminUser._id), email: adminUser.email, fullName: adminUser.fullName },
        false
      );
    }
  });

  afterAll(async () => {
    try {
      const {
        users,
        pricingCards,
        coupons,
        payments,
        subscriptions,
        webhookLogs,
        adminActivity,
        desktopReleases,
        refreshTokens
      } = await getCollections();

      await Promise.all([
        pricingCards.deleteMany({ id: testPlanId }),
        coupons.deleteMany({ code: testCouponCode }),
        createdPaymentId ? payments.deleteMany({ _id: createdPaymentId }).catch(() => {}) : Promise.resolve(),
        payments.deleteMany({ userEmail: customerEmail }),
        subscriptions.deleteMany({ userEmail: customerEmail }),
        desktopReleases.deleteMany({ version: testReleaseVersion }),
        desktopReleases.updateOne({ version: "1.0.0", channel: "stable" }, { $set: { isLatest: true, isActive: true } }),
        createdWebhookId && ObjectId.isValid(createdWebhookId)
          ? webhookLogs.deleteMany({ _id: new ObjectId(createdWebhookId) })
          : Promise.resolve(),
        adminActivity.deleteMany({
          targetId: {
            $in: [
              testPlanId,
              customerUserId,
              createdPaymentId,
              createdSubscriptionId,
              createdWebhookId,
              createdDesktopReleaseId
            ].filter(Boolean)
          }
        }),
        adminActivity.deleteMany({ summary: { $regex: customerEmail } }),
        adminActivity.deleteMany({ summary: { $regex: testCouponCode } }),
        adminActivity.deleteMany({ summary: { $regex: testReleaseVersion } })
      ]);

      if (customerUserId) {
        const custDoc = await findUserByEmail(customerEmail);
        if (custDoc) {
          await Promise.all([
            refreshTokens.deleteMany({ userId: custDoc._id }),
            users.deleteMany({ _id: custDoc._id })
          ]);
        }
      }

      if (createdTemporaryAdmin) {
        await users.deleteMany({ email: SUPER_ADMIN_EMAIL });
      }
      if (createdSubscriptionId) {
        await subscriptions.deleteMany({ userEmail: customerEmail });
      }
    } finally {
      await closeDatabase();
    }
  });

  it("serves pricing cards and config from MongoDB pricing_cards collection", async () => {
    const res = await request(app).get("/api/pricing");
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(Array.isArray(res.body.cards)).toBe(true);
    const ids = (res.body.cards as Array<{ id: string }>).map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(["trial", "pro", "premium"]));
    expect(res.body.config?.key).toBe("global");
  });

  it("strictly denies Admin Dashboard APIs to non-admin users even if DB role is tampered", async () => {
    const res1 = await request(app)
      .get("/api/admin/overview")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res1.status).toBe(403);
    expect(res1.body.code).toBe("ADMIN_FORBIDDEN");

    // Simulate tampered DB role="admin" on a non-admin email
    const { users } = await getCollections();
    await users.updateOne({ email: customerEmail }, { $set: { role: "admin" } });

    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.isAdmin).toBe(false);
    expect(meRes.body.user.role).not.toBe("admin");

    const res2 = await request(app)
      .get("/api/admin/users")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(res2.status).toBe(403);
    expect(res2.body.code).toBe("ADMIN_FORBIDDEN");

    // Restore clean user role
    await users.updateOne({ email: customerEmail }, { $set: { role: "user" } });
  });

  it("prevents assigning admin role to any other user via Admin Users endpoint", async () => {
    const badRoleRes = await request(app)
      .patch(`/api/admin/users/${customerUserId}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "admin" });
    expect(badRoleRes.status).toBe(400);

    const goodRoleRes = await request(app)
      .patch(`/api/admin/users/${customerUserId}/role`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "vip" });
    expect(goodRoleRes.status).toBe(200);
    expect(goodRoleRes.body.user.role).toBe("vip");
  });

  it("supports suspend & reactivate user lifecycle and blocks suspended tokens", async () => {
    const suspRes = await request(app)
      .patch(`/api/admin/users/${customerUserId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "suspended", reason: "Policy review" });
    expect(suspRes.status).toBe(200);
    expect(suspRes.body.user.status).toBe("suspended");

    const blockedRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.code).toBe("ACCOUNT_SUSPENDED");

    const reactivateRes = await request(app)
      .patch(`/api/admin/users/${customerUserId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "active", reason: "" });
    expect(reactivateRes.status).toBe(200);
    expect(reactivateRes.body.user.status).toBe("active");
  });

  it("persists pricing_cards changes to MongoDB and streams real-time SSE updates immediately", async () => {
    const createRes = await request(app)
      .post("/api/admin/pricing")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        id: testPlanId,
        name: "Enterprise Live Test",
        tagline: "High throughput plan created in Vitest",
        tierHighlight: "Test Tier",
        regularUsd: 29.99,
        regularInr: 2700,
        launchInr: 499,
        yearlyInr: 25920,
        yearlyUsd: 288,
        listenQuota: "80 hrs Audio Listen",
        ocrQuota: "500 OCR reads",
        listenHoursLimit: 80,
        ocrLimit: 500,
        features: ["80 hrs Audio Listen", "Priority Streaming"],
        ctaLabel: "Select Enterprise",
        isActive: true,
        sortOrder: 99
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.card.id).toBe(testPlanId);

    // Start ephemeral HTTP server to verify real-time SSE emission on price increment
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as { port: number };

    try {
      const ssePromise = new Promise<string>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("SSE pricing_update timeout")), 4000);
        const req = http.get(`http://127.0.0.1:${addr.port}/api/pricing/stream`, (res) => {
          let buf = "";
          res.setEncoding("utf8");
          res.on("data", (chunk: string) => {
            buf += chunk;
            if (buf.includes("event: pricing_update") && buf.includes('"launchInr":799')) {
              clearTimeout(timeout);
              req.destroy();
              res.destroy();
              resolve(buf);
            }
          });
        });
        req.on("error", (err) => {
          clearTimeout(timeout);
          reject(err);
        });
      });

      // Small delay for SSE subscription registration, then admin increases price
      await new Promise((r) => setTimeout(r, 80));
      const patchRes = await request(app)
        .patch(`/api/admin/pricing/${testPlanId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ launchInr: 799, regularInr: 3200 });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.card.launchInr).toBe(799);

      const sseOutput = await ssePromise;
      expect(sseOutput).toContain("event: pricing_update");
      expect(sseOutput).toContain('"regularInr":3200');
    } finally {
      server.closeAllConnections?.();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }

    const delRes = await request(app)
      .delete(`/api/admin/pricing/${testPlanId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
  });

  it("manages coupons, payments, invoices, refunds, subscriptions & webhooks", async () => {
    const couponRes = await request(app)
      .post("/api/admin/coupons")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: testCouponCode,
        description: "25% Vitest promo",
        discountType: "percent",
        discountValue: 25,
        isActive: true
      });
    expect(couponRes.status).toBe(201);
    const couponId = couponRes.body.coupon.id;

    const valRes = await request(app)
      .post("/api/pricing/validate-coupon")
      .send({ code: testCouponCode, planId: "pro", subtotalInr: 1000 });
    expect(valRes.status).toBe(200);
    expect(valRes.body.valid).toBe(true);
    expect(valRes.body.discountInr).toBe(250);
    expect(valRes.body.finalInr).toBe(750);

    const payRes = await request(app)
      .post("/api/admin/payments")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        userEmail: customerEmail,
        planId: "pro",
        billingCycle: "monthly",
        amountInr: 900,
        gateway: "razorpay",
        status: "succeeded"
      });
    expect(payRes.status).toBe(201);
    createdPaymentId = payRes.body.payment.id;
    createdSubscriptionId = payRes.body.subscription?.id || "";

    const invRes = await request(app)
      .get(`/api/admin/payments/${createdPaymentId}/invoice`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(invRes.status).toBe(200);
    expect(invRes.headers["content-type"]).toContain("text/html");
    expect(invRes.text).toContain(payRes.body.payment.invoiceNumber);

    const refundRes = await request(app)
      .post(`/api/admin/payments/${createdPaymentId}/refund`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ reason: "Vitest refund check" });
    expect(refundRes.status).toBe(200);
    expect(refundRes.body.payment.status).toBe("refunded");

    if (createdSubscriptionId) {
      const subRes = await request(app)
        .patch(`/api/admin/subscriptions/${createdSubscriptionId}`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ action: "renew_month" });
      expect(subRes.status).toBe(200);
    }

    const whRes = await request(app)
      .post("/api/admin/webhooks/test")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ gateway: "razorpay" });
    expect(whRes.status).toBe(200);
    expect(whRes.body.webhook.signatureVerified).toBe(true);
    createdWebhookId = whRes.body.webhook.id;

    const delCouponRes = await request(app)
      .delete(`/api/admin/coupons/${couponId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delCouponRes.status).toBe(200);
  });

  it("reads overview metrics and product configuration cleanly", async () => {
    const ovRes = await request(app)
      .get("/api/admin/overview")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(ovRes.status).toBe(200);
    expect(typeof ovRes.body.overview.totalUsers).toBe("number");
    expect(ovRes.body.overview.activePlansCount).toBeGreaterThanOrEqual(3);

    const cfgRes = await request(app)
      .get("/api/admin/config")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.config.features.audioListenEnabled).toBe(true);
  });

  it("manages subscriptions (assign, filter active/expired, extend days, set status)", async () => {
    const createSub = await request(app)
      .post("/api/admin/subscriptions")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        userEmail: customerEmail,
        planId: "pro",
        billingCycle: "monthly",
        status: "active",
        durationDays: 15
      });
    expect(createSub.status).toBe(201);
    const subId = createSub.body.subscription.id;

    const extRes = await request(app)
      .patch(`/api/admin/subscriptions/${subId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ action: "extend_days", days: 10 });
    expect(extRes.status).toBe(200);
    expect(extRes.body.subscription.status).toBe("active");

    const expRes = await request(app)
      .patch(`/api/admin/subscriptions/${subId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ action: "expire" });
    expect(expRes.status).toBe(200);
    expect(expRes.body.subscription.status).toBe("expired");

    const filterExpired = await request(app)
      .get(`/api/admin/subscriptions?status=expired&q=${encodeURIComponent(customerEmail)}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(filterExpired.status).toBe(200);
    expect(filterExpired.body.subscriptions.some((s: { id: string }) => s.id === subId)).toBe(true);
  });

  it("manages desktop app versions, mandatory updates, public latest endpoint & admin activity logs", async () => {
    const createRel = await request(app)
      .post("/api/admin/desktop-releases")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        version: testReleaseVersion,
        title: "Vitest Desktop Update",
        channel: "stable",
        platforms: ["windows", "macos"],
        releaseNotes: "Includes deterministic vitest patch",
        isLatest: true,
        mandatory: true,
        minSupportedVersion: "2.0.0",
        isActive: true
      });
    expect(createRel.status).toBe(201);
    createdDesktopReleaseId = createRel.body.release.id;
    expect(createRel.body.release.version).toBe(testReleaseVersion);
    expect(createRel.body.release.mandatory).toBe(true);

    const publicCheck = await request(app).get("/api/desktop/latest?version=1.0.0&channel=stable");
    expect(publicCheck.status).toBe(200);
    expect(publicCheck.body.updateAvailable).toBe(true);
    expect(publicCheck.body.mandatory).toBe(true);
    expect(publicCheck.body.latestRelease.version).toBe(testReleaseVersion);

    const activityRes = await request(app)
      .get("/api/admin/activity?category=desktop")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(activityRes.status).toBe(200);
    expect(
      activityRes.body.logs.some(
        (l: { action: string; summary: string }) =>
          l.action === "DESKTOP_RELEASE_PUBLISHED" && l.summary.includes(testReleaseVersion)
      )
    ).toBe(true);

    const delRel = await request(app)
      .delete(`/api/admin/desktop-releases/${createdDesktopReleaseId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRel.status).toBe(200);
    await request(app)
      .get("/api/admin/desktop-releases")
      .set("Authorization", `Bearer ${adminToken}`);
  });
});

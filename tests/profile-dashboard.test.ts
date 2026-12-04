import { ObjectId } from "mongodb";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApiApp } from "../server/app";
import { ensurePricingCardsSeeded } from "../server/db/admin.repo";
import { closeDatabase, connectToDatabase, getCollections } from "../server/db/client";
import { incrementUserUsageRepo } from "../server/db/profile.repo";

const app = createApiApp();
const primaryEmail = `profile_user_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@example.com`;
const secondaryEmail = `profile_other_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@example.com`;

let primaryToken = "";
let primaryUserId = "";
let secondaryToken = "";
let secondaryUserId = "";
let ownedPaymentId = "";

describe("User Profile, Plan Tracking, Usage & Customizations API", () => {
  beforeAll(async () => {
    await connectToDatabase();
    await ensurePricingCardsSeeded();

    const reg1 = await request(app).post("/api/auth/register").send({
      fullName: "Profile Primary User",
      email: primaryEmail,
      password: "Password1234",
      rememberMe: true
    });
    expect(reg1.status).toBe(201);
    primaryToken = reg1.body.token;
    primaryUserId = reg1.body.user.id;

    const reg2 = await request(app).post("/api/auth/register").send({
      fullName: "Profile Other User",
      email: secondaryEmail,
      password: "Password1234",
      rememberMe: true
    });
    expect(reg2.status).toBe(201);
    secondaryToken = reg2.body.token;
    secondaryUserId = reg2.body.user.id;
  });

  afterAll(async () => {
    try {
      const {
        users,
        refreshTokens,
        subscriptions,
        payments,
        userUsage,
        chats,
        templates,
        adminActivity
      } = await getCollections();

      for (const [uid, email] of [
        [primaryUserId, primaryEmail],
        [secondaryUserId, secondaryEmail]
      ]) {
        if (!uid) continue;
        const oid = ObjectId.isValid(uid) ? new ObjectId(uid) : uid;
        await Promise.all([
          subscriptions.deleteMany({ userId: { $in: [uid, email] } }),
          payments.deleteMany({ userId: { $in: [uid, email] } }),
          userUsage.deleteMany({ userId: uid }),
          chats.deleteMany({ userId: { $in: [oid, uid] } }),
          templates.deleteMany({ userId: { $in: [oid, uid] } }),
          refreshTokens.deleteMany({ userId: { $in: [oid, uid] } }),
          users.deleteOne({ _id: oid }),
          adminActivity.deleteMany({ actorEmail: email })
        ]);
      }
    } finally {
      await closeDatabase();
    }
  });

  it("rejects unauthenticated access to /api/profile endpoints with 401", async () => {
    const getRes = await request(app).get("/api/profile");
    expect(getRes.status).toBe(401);

    const patchRes = await request(app)
      .patch("/api/profile/account")
      .send({ fullName: "Unauthenticated" });
    expect(patchRes.status).toBe(401);
  });

  it("returns active plan dates, remaining days, real usage increments, and invoice download", async () => {
    // Activate free trial so the user has a real subscription & payment record
    const trialRes = await request(app)
      .post("/api/payments/activate-trial")
      .set("Authorization", `Bearer ${primaryToken}`)
      .send({ fullName: "Profile Primary User", email: primaryEmail });

    expect(trialRes.status).toBe(200);
    expect(trialRes.body.ok).toBe(true);

    // Create a real chat + increment usage counters (30 min listen + 4 OCR reads + 7 transcriptions)
    const chatRes = await request(app)
      .post("/api/chats")
      .set("Authorization", `Bearer ${primaryToken}`)
      .send({ title: "System Design Mock Session", provider: "gemini" });
    expect(chatRes.status).toBe(201);

    await incrementUserUsageRepo(primaryUserId, {
      listenSeconds: 1800,
      ocrReads: 4,
      audioTranscriptions: 7
    });

    const res = await request(app)
      .get("/api/profile")
      .set("Authorization", `Bearer ${primaryToken}`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    const { profile } = res.body;

    expect(profile.user.email).toBe(primaryEmail);
    expect(profile.user.isAdmin).toBe(false);
    expect(profile.subscription?.planId).toBe("trial");
    expect(profile.subscriptionWindow.hasPlan).toBe(true);
    expect(profile.subscriptionWindow.isActive).toBe(true);
    expect(profile.subscriptionWindow.activatedAt).toBeTruthy();
    expect(profile.subscriptionWindow.expiresAt).toBeTruthy();
    expect(profile.subscriptionWindow.daysRemaining).toBeGreaterThanOrEqual(1);

    expect(profile.usage.listenSecondsUsed).toBe(1800);
    expect(profile.usage.listenHoursUsed).toBe(0.5);
    expect(profile.usage.audioTranscriptionsCount).toBe(7);
    expect(profile.usage.ocrReadsUsed).toBe(4);
    expect(profile.usage.totalChats).toBeGreaterThanOrEqual(1);
    expect(profile.quotas.ocrReads.limit).toBeGreaterThan(0);

    // Recharts usageAnalytics payload assertions
    expect(profile.usageAnalytics.totals.totalChats).toBeGreaterThanOrEqual(1);
    expect(profile.usageAnalytics.totals.audioTranscriptions).toBe(7);
    expect(profile.usageAnalytics.totals.ocrOperations).toBe(4);
    expect(profile.usageAnalytics.dailySeries.length).toBe(30);
    const todayPoint = profile.usageAnalytics.dailySeries[29];
    expect(todayPoint.audioTranscriptions).toBe(7);
    expect(todayPoint.ocrOperations).toBe(4);
    expect(todayPoint.chats).toBeGreaterThanOrEqual(1);
    expect(profile.usageAnalytics.providerBreakdown.some((p: { provider: string }) => p.provider === "gemini")).toBe(true);

    expect(Array.isArray(profile.payments)).toBe(true);
    expect(profile.payments.length).toBeGreaterThanOrEqual(1);
    ownedPaymentId = profile.payments[0].id;

    // Owner can download their invoice HTML
    const invoiceRes = await request(app)
      .get(`/api/profile/payments/${ownedPaymentId}/invoice`)
      .set("Authorization", `Bearer ${primaryToken}`);
    expect(invoiceRes.status).toBe(200);
    expect(invoiceRes.headers["content-type"]).toContain("text/html");
    expect(invoiceRes.text).toContain(profile.payments[0].invoiceNumber);

    // Another signed-in user CANNOT download someone else's invoice
    const stolenRes = await request(app)
      .get(`/api/profile/payments/${ownedPaymentId}/invoice`)
      .set("Authorization", `Bearer ${secondaryToken}`);
    expect(stolenRes.status).toBe(404);
  });

  it("supports updating display name, auto-renew, customizations, BYOK keys, and password change", async () => {
    const nameRes = await request(app)
      .patch("/api/profile/account")
      .set("Authorization", `Bearer ${primaryToken}`)
      .send({ fullName: "Updated Profile Name" });
    expect(nameRes.status).toBe(200);
    expect(nameRes.body.user.fullName).toBe("Updated Profile Name");

    const renewRes = await request(app)
      .patch("/api/profile/subscription")
      .set("Authorization", `Bearer ${primaryToken}`)
      .send({ autoRenew: false });
    expect(renewRes.status).toBe(200);
    expect(renewRes.body.subscription.autoRenew).toBe(false);

    const settingsRes = await request(app)
      .post("/api/settings")
      .set("Authorization", `Bearer ${primaryToken}`)
      .send({
        apiKeys: { gemini: "AIzaTestProfileKey1234567890" },
        templateSettings: {
          role: "Staff Backend Engineer",
          answerStyle: "system_design",
          teleprompterMode: true
        }
      });
    expect(settingsRes.status).toBe(200);

    // Wrong current password rejected
    const badPwRes = await request(app)
      .post("/api/profile/password")
      .set("Authorization", `Bearer ${primaryToken}`)
      .send({
        currentPassword: "WrongPassword99",
        newPassword: "NewStrongPassword123",
        confirmPassword: "NewStrongPassword123"
      });
    expect(badPwRes.status).toBe(400);

    // Valid password change succeeds
    const goodPwRes = await request(app)
      .post("/api/profile/password")
      .set("Authorization", `Bearer ${primaryToken}`)
      .send({
        currentPassword: "Password1234",
        newPassword: "NewStrongPassword123",
        confirmPassword: "NewStrongPassword123"
      });
    expect(goodPwRes.status).toBe(200);

    // Verify new password logs in cleanly
    const loginRes = await request(app).post("/api/auth/login").send({
      email: primaryEmail,
      password: "NewStrongPassword123",
      rememberMe: false
    });
    expect(loginRes.status).toBe(200);

    // Verify GET /api/profile reflects all updates + masked API key status (without leaking raw key in mask)
    const finalProfileRes = await request(app)
      .get("/api/profile")
      .set("Authorization", `Bearer ${primaryToken}`);
    expect(finalProfileRes.status).toBe(200);
    expect(finalProfileRes.body.profile.user.fullName).toBe("Updated Profile Name");
    expect(finalProfileRes.body.profile.subscription.autoRenew).toBe(false);
    expect(finalProfileRes.body.profile.templateSettings.role).toBe("Staff Backend Engineer");
    expect(finalProfileRes.body.profile.templateSettings.answerStyle).toBe("system_design");
    expect(finalProfileRes.body.profile.savedApiKeysMask.gemini).toBe(true);
  });
});

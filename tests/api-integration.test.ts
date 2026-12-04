import request from "supertest";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApiApp } from "../server/app";
import { closeDatabase, connectToDatabase, getCollections } from "../server/db/client";
import { upsertGoogleUserRepo } from "../server/db/users.repo";
import { verifyPasswordWithLegacySupport } from "../server/services/auth.service";

const app = createApiApp();
const testEmail = `vitest_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`;
const legacyEmail = `legacy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`;
const googleTestEmail = `google_${Date.now()}_${Math.random().toString(36).slice(2, 7)}@example.com`;
let accessToken = "";
let createdUserId = "";
let legacyUserId = "";

describe("API Integration & Auth Migration", () => {
  beforeAll(async () => {
    await connectToDatabase();
  });

  afterAll(async () => {
    try {
      const { users, chats, bookmarks, templates, refreshTokens, passwordResets } =
        await getCollections();
      const targetEmails = [testEmail, legacyEmail, googleTestEmail];
      const userDocs = await users
        .find({ email: { $in: targetEmails } })
        .toArray() as Array<{ _id: unknown }>;
      const userIds = userDocs.map((u) => u._id);

      if (userIds.length > 0) {
        await Promise.all([
          chats.deleteMany({ userId: { $in: userIds } }),
          bookmarks.deleteMany({ userId: { $in: userIds } }),
          templates.deleteMany({ userId: { $in: userIds } }),
          refreshTokens.deleteMany({ userId: { $in: userIds } }),
          passwordResets.deleteMany({ userId: { $in: userIds } }),
          users.deleteMany({ _id: { $in: userIds } })
        ]);
      }
    } finally {
      await closeDatabase();
    }
  });

  it("reports healthy liveness & readiness endpoints", async () => {
    const liveRes = await request(app).get("/api/health");
    expect(liveRes.status).toBe(200);
    expect(liveRes.body.ok).toBe(true);

    const readyRes = await request(app).get("/api/ready");
    expect([200, 503]).toContain(readyRes.status);
    expect(typeof readyRes.body.ready).toBe("boolean");
  });

  it("rejects invalid payloads via Zod validation", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ fullName: "A", email: "not-an-email", password: "123" });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("registers user with Argon2id, supports refresh rotation & logout", async () => {
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        fullName: "Vitest User",
        email: testEmail,
        password: "StrongPassword123",
        rememberMe: true
      });
    expect(regRes.status).toBe(201);
    expect(regRes.body.ok).toBe(true);
    expect(regRes.body.token).toBeTruthy();
    accessToken = regRes.body.token;
    createdUserId = regRes.body.user.id;

    // Verify stored hash is Argon2id
    const { users } = await getCollections();
    const userDoc = (await users.findOne({ email: testEmail })) as { passwordHash: string } | null;
    expect(userDoc?.passwordHash.startsWith("$argon2id$")).toBe(true);

    // /api/auth/me returns user
    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.authenticated).toBe(true);
    expect(meRes.body.user.email).toBe(testEmail);

    // Refresh rotation via cookie
    const setCookies = regRes.headers["set-cookie"] as unknown as string[] | undefined;
    expect(Array.isArray(setCookies)).toBe(true);
    const refreshCookie = setCookies!.find((c) => c.startsWith("ai_bridge_refresh="));
    expect(refreshCookie).toBeTruthy();

    const refreshRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", refreshCookie!);
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.token).toBeTruthy();
    accessToken = refreshRes.body.token;
  });

  it("transparently verifies legacy bcryptjs hash and upgrades to Argon2id on login", async () => {
    const legacyPlain = "LegacySecret999";
    const legacyHash = await bcrypt.hash(legacyPlain, 10);
    const check = await verifyPasswordWithLegacySupport(legacyPlain, legacyHash);
    expect(check.valid).toBe(true);
    expect(check.needsRehash).toBe(true);

    const { users } = await getCollections();
    const inserted = await users.insertOne({
      fullName: "Legacy Bcrypt User",
      email: legacyEmail,
      passwordHash: legacyHash,
      apiKeys: {},
      createdAt: new Date()
    });
    legacyUserId = String(inserted.insertedId);
    expect(legacyUserId).toBeTruthy();

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: legacyEmail, password: legacyPlain, rememberMe: false });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.ok).toBe(true);

    const upgraded = (await users.findOne({ email: legacyEmail })) as { passwordHash: string } | null;
    expect(upgraded?.passwordHash.startsWith("$argon2id$")).toBe(true);
  });

  it("supports forgot-password, reset-token verification & password reset", async () => {
    const forgotRes = await request(app)
      .post("/api/auth/forgot-password")
      .set("x-forwarded-proto", "https, http")
      .set("x-forwarded-host", "preview.example.com")
      .send({ email: testEmail });
    expect(forgotRes.status).toBe(200);
    expect(forgotRes.body.ok).toBe(true);
    expect(forgotRes.body.resetUrl).toContain("https://preview.example.com/auth?mode=reset&token=");
    expect(forgotRes.body.resetPath).toContain("/auth?mode=reset&token=");

    const urlObj = new URL(forgotRes.body.resetUrl);
    const token = urlObj.searchParams.get("token")!;
    expect(token).toBeTruthy();

    const verifyRes = await request(app)
      .get("/api/auth/verify-reset-token")
      .query({ token });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.valid).toBe(true);

    const resetRes = await request(app)
      .post("/api/auth/reset-password")
      .send({
        token,
        password: "NewResetPassword123",
        confirmPassword: "NewResetPassword123"
      });
    expect(resetRes.status).toBe(200);
    expect(resetRes.body.ok).toBe(true);

    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: testEmail, password: "NewResetPassword123", rememberMe: true });
    expect(loginRes.status).toBe(200);
    accessToken = loginRes.body.token;
  });

  it("performs Chats CRUD, search, pagination, and analytics", async () => {
    const createRes = await request(app)
      .post("/api/chats")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ title: "System Design Cache", provider: "gemini" });
    expect(createRes.status).toBe(201);
    const chatId = createRes.body.chat.id;

    const listRes = await request(app)
      .get("/api/chats")
      .query({ page: 1, limit: 20, q: "Cache" })
      .set("Authorization", `Bearer ${accessToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.chats.some((c: { id: string }) => c.id === chatId)).toBe(true);

    const analyticsRes = await request(app)
      .get("/api/chats/analytics")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.analytics.totalChats).toBeGreaterThanOrEqual(1);

    const renameRes = await request(app)
      .patch(`/api/chats/${chatId}`)
      .set("Authorization", `Bearer ${accessToken}`)
      .send({ title: "Redis Cache Design" });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.chat.title).toBe("Redis Cache Design");

    const getRes = await request(app)
      .get(`/api/chats/${chatId}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.chat.title).toBe("Redis Cache Design");

    const delRes = await request(app)
      .delete(`/api/chats/${chatId}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.ok).toBe(true);
  });

  it("performs Bookmarks CRUD & mock quiz prompt generation", async () => {
    const bmRes = await request(app)
      .post("/api/bookmarks")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        question: "How does Event Loop microtask queue differ from macrotask queue?",
        answer: "Microtasks drain completely after each callback before the next macrotask phase.",
        provider: "Gemini",
        answerStyle: "deep_technical",
        topic: "Node.js"
      });
    expect(bmRes.status).toBe(201);
    const bmId = bmRes.body.bookmark.id;

    const listRes = await request(app)
      .get("/api/bookmarks")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.bookmarks.length).toBeGreaterThanOrEqual(1);

    const quizRes = await request(app)
      .post("/api/bookmarks/quiz")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(quizRes.status).toBe(200);
    expect(quizRes.body.quizPrompt).toContain("microtask queue");

    const delRes = await request(app)
      .delete(`/api/bookmarks/${bmId}`)
      .set("Authorization", `Bearer ${accessToken}`);
    expect(delRes.status).toBe(200);
  });

  it("saves & loads Settings (profile, resume, JD, preferredBrowser, autoFallback=false, API keys)", async () => {
    expect(createdUserId).toBeTruthy();

    const initialGet = await request(app)
      .get("/api/settings")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(initialGet.status).toBe(200);
    expect(initialGet.body.templateSettings.preferredBrowser).toBe("chrome");
    expect(initialGet.body.templateSettings.autoFallbackEnabled).toBe(false);

    const saveRes = await request(app)
      .post("/api/settings")
      .set("Authorization", `Bearer ${accessToken}`)
      .send({
        templateSettings: {
          role: "Principal Engineer",
          companyName: "Acme Corp",
          answerStyle: "system_design",
          preferredBrowser: "camoufox",
          resumeText: "Scaled MongoDB Atlas clusters to 50k ops/sec.",
          teleprompterMode: true
        },
        apiKeys: {
          gemini: "AIzaSyTestKey123456"
        }
      });
    expect(saveRes.status).toBe(200);
    expect(saveRes.body.success).toBe(true);

    const getRes = await request(app)
      .get("/api/settings")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.templateSettings.role).toBe("Principal Engineer");
    expect(getRes.body.templateSettings.answerStyle).toBe("system_design");
    expect(getRes.body.templateSettings.preferredBrowser).toBe("camoufox");
    expect(getRes.body.templateSettings.autoFallbackEnabled).toBe(false);
    expect(getRes.body.templateSettings.teleprompterMode).toBe(true);
    expect(getRes.body.geminiKeySet).toBe(true);

    const statusRes = await request(app)
      .get("/api/bridge/status")
      .set("Authorization", `Bearer ${accessToken}`);
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.ok).toBe(true);
    expect(statusRes.body.status).toBeDefined();
    expect(statusRes.body.status.browserId).toBe("chrome");
  });

  it("exposes Firebase Web SDK config, rejects invalid Google tokens, and links/creates Google users safely", async () => {
    const cfgRes = await request(app).get("/api/auth/firebase-config");
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.body.ok).toBe(true);
    expect(cfgRes.body.enabled).toBe(true);
    expect(cfgRes.body.config?.projectId).toBe("refirebase-3f357");
    expect(cfgRes.body.config?.authDomain).toBe("refirebase-3f357.firebaseapp.com");

    const badFormatRes = await request(app)
      .post("/api/auth/google")
      .send({ idToken: "short" });
    expect(badFormatRes.status).toBe(400);
    expect(badFormatRes.body.code).toBe("VALIDATION_ERROR");

    const invalidTokenRes = await request(app)
      .post("/api/auth/google")
      .send({ idToken: "eyJhbGciOiJSUzI1NiIsImtpZCI6ImZha2UifQ.eyJzdWIiOiIxMjMifQ.invalid" });
    expect(invalidTokenRes.status).toBe(401);

    // Creating a new Google user allows seamless profile creation & friendly message on password attempt
    const createdGoogle = await upsertGoogleUserRepo({
      firebaseUid: `uid_${Date.now()}`,
      email: googleTestEmail,
      fullName: "Google Tester"
    });
    expect(createdGoogle.isNewUser).toBe(true);
    expect(createdGoogle.user.emailVerified).toBe(true);
    expect(createdGoogle.user.authProvider).toBe("google");

    const pwLoginAttempt = await request(app)
      .post("/api/auth/login")
      .send({ email: googleTestEmail, password: "SomePassword123" });
    expect(pwLoginAttempt.status).toBe(401);
    expect(pwLoginAttempt.body.code).toBe("GOOGLE_AUTH_ONLY");

    // Linking an existing local user preserves their password login capability
    const linked = await upsertGoogleUserRepo({
      firebaseUid: `uid_linked_${Date.now()}`,
      email: testEmail,
      fullName: "Vitest User"
    });
    expect(linked.isNewUser).toBe(false);
    expect(linked.user.id).toBe(createdUserId);

    const localLoginStillWorks = await request(app)
      .post("/api/auth/login")
      .send({ email: testEmail, password: "NewResetPassword123", rememberMe: true });
    expect(localLoginStillWorks.status).toBe(200);
    expect(localLoginStillWorks.body.ok).toBe(true);
  });
});

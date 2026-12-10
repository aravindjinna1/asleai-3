import { ObjectId } from "mongodb";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApiApp } from "../server/app";
import { closeDatabase, connectToDatabase, getCollections } from "../server/db/client";
import { computeReviewInitials, deriveShortQuote } from "../server/db/reviews.repo";
import { findUserByEmail, insertUser } from "../server/db/users.repo";
import { signAccessToken } from "../server/services/auth.service";
import { SUPER_ADMIN_EMAIL } from "../client/shared/admin";
import { PLACEMENT_REVIEWS } from "../client/shared/placement-reviews";
import { adminReviewStatusSchema, createReviewSchema } from "../client/shared/schemas";

const app = createApiApp();
const markerCompany = `VitestCorp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
const customerEmail = `rev_cust_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@example.com`;

let customerToken = "";
let customerUserId = "";
let adminToken = "";
let createdTemporaryAdmin = false;
const createdReviewIds: string[] = [];

describe("Candidate Reviews Submission & Admin Moderation Workflow", () => {
  beforeAll(async () => {
    await connectToDatabase();

    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        fullName: "Review Test Candidate",
        email: customerEmail,
        password: "StrongPassword123",
        rememberMe: true
      });
    expect(regRes.status).toBe(201);
    customerToken = regRes.body.token;
    customerUserId = regRes.body.user.id;

    const adminUser = await findUserByEmail(SUPER_ADMIN_EMAIL);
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
      const { reviews, users, refreshTokens, adminActivity } = await getCollections();
      await Promise.all([
        reviews.deleteMany({ company: markerCompany }),
        adminActivity.deleteMany({ summary: { $regex: markerCompany } }),
        createdReviewIds.length > 0
          ? adminActivity.deleteMany({ targetId: { $in: createdReviewIds } })
          : Promise.resolve()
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
    } finally {
      await closeDatabase();
    }
  });

  it("computes candidate initials and headline quote fallbacks cleanly", () => {
    expect(computeReviewInitials("Aarav Sharma")).toBe("AS");
    expect(computeReviewInitials("Neha")).toBe("NE");
    expect(computeReviewInitials("   ")).toBe("QR");

    expect(deriveShortQuote("Short explicit headline", "Longer full story description")).toBe(
      "Short explicit headline"
    );
    const longDesc = "A".repeat(250);
    const derived = deriveShortQuote("", longDesc);
    expect(derived.length).toBeLessThanOrEqual(220);
    expect(derived.endsWith("...")).toBe(true);
  });

  it("validates review payloads strictly and rejects NoSQL operator injection", () => {
    const valid = createReviewSchema.safeParse({
      name: "Meera Nair",
      city: "Bengaluru",
      country: "India",
      company: "Stripe",
      role: "Staff Engineer",
      track: "product",
      description: "Live system design prompts stayed crisp through four technical rounds."
    });
    expect(valid.success).toBe(true);

    const shortDesc = createReviewSchema.safeParse({
      name: "Meera Nair",
      city: "Bengaluru",
      country: "India",
      company: "Stripe",
      role: "Staff Engineer",
      track: "product",
      description: "Too short"
    });
    expect(shortDesc.success).toBe(false);

    const operatorObj = createReviewSchema.safeParse({
      name: { $ne: "" },
      city: "Bengaluru",
      country: "India",
      company: "Stripe",
      role: "Staff Engineer",
      track: "product",
      description: "Attempting operator object in candidate review payload."
    });
    expect(operatorObj.success).toBe(false);

    expect(adminReviewStatusSchema.safeParse({ status: "approved" }).success).toBe(true);
    expect(adminReviewStatusSchema.safeParse({ status: "published_hack" }).success).toBe(false);
  });

  it("does NOT expose any public GET /api/reviews endpoint to leak unmoderated reviews", async () => {
    const getRes = await request(app).get("/api/reviews");
    expect(getRes.status).toBe(404);
  });

  it("saves submitted review to reviews collection with status pending without returning or exposing public listings", async () => {
    const res = await request(app)
      .post("/api/reviews")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        name: "Rohan Verma",
        city: "Hyderabad",
        country: "India",
        company: markerCompany,
        role: "Senior Backend Engineer",
        track: "product",
        roundsCleared: "Coding · Architecture · Bar Raiser",
        workflowUsed: "16kHz Listen + Read Screen OCR",
        breakthrough: "Structured system trade-offs in 2 seconds",
        shortQuote: "Kept me calm across all 3 backend architecture panels.",
        description:
          "Used Quick Round AI live audio listen and screen OCR across distributed systems follow-ups and cleared the final loop."
      });

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(res.body.review).toBeUndefined();

    const { reviews } = await getCollections();
    const persisted = (await reviews.findOne({ company: markerCompany })) as Record<
      string,
      unknown
    > | null;
    expect(persisted).not.toBeNull();
    expect(persisted?.status).toBe("pending");
    expect(persisted?.name).toBe("Rohan Verma");
    expect(persisted?.submitterEmail).toBe(customerEmail.toLowerCase());
    if (persisted?._id) {
      createdReviewIds.push(String(persisted._id));
    }
  });

  it("denies /api/admin/reviews to unauthenticated and non-admin callers", async () => {
    const unauth = await request(app).get("/api/admin/reviews");
    expect(unauth.status).toBe(401);

    const nonAdmin = await request(app)
      .get("/api/admin/reviews")
      .set("Authorization", `Bearer ${customerToken}`);
    expect(nonAdmin.status).toBe(403);
    expect(nonAdmin.body.code).toBe("ADMIN_FORBIDDEN");
  });

  it("lists ONLY DB-submitted reviews in /api/admin/reviews (never static defaults) and supports approve/reject/delete", async () => {
    const listRes = await request(app)
      .get(`/api/admin/reviews?q=${encodeURIComponent(markerCompany)}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.ok).toBe(true);
    expect(Array.isArray(listRes.body.reviews)).toBe(true);
    expect(listRes.body.reviews.length).toBe(1);

    // Ensure static default PLACEMENT_REVIEWS IDs are never mixed into admin review results
    const staticIds = new Set(PLACEMENT_REVIEWS.map((r) => r.id));
    const fullList = await request(app)
      .get("/api/admin/reviews?limit=100")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(fullList.status).toBe(200);
    for (const item of fullList.body.reviews as Array<{ id: string }>) {
      expect(staticIds.has(item.id)).toBe(false);
    }

    const targetId = listRes.body.reviews[0].id as string;
    expect(ObjectId.isValid(targetId)).toBe(true);

    // Approve
    const approveRes = await request(app)
      .patch(`/api/admin/reviews/${targetId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "approved" });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.review.status).toBe("approved");

    // Reject
    const rejectRes = await request(app)
      .patch(`/api/admin/reviews/${targetId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "rejected" });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.review.status).toBe("rejected");

    // Delete
    const delRes = await request(app)
      .delete(`/api/admin/reviews/${targetId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.ok).toBe(true);

    const afterDel = await request(app)
      .get(`/api/admin/reviews?q=${encodeURIComponent(markerCompany)}`)
      .set("Authorization", `Bearer ${adminToken}`);
    expect(afterDel.status).toBe(200);
    expect(afterDel.body.reviews.length).toBe(0);
  });
});

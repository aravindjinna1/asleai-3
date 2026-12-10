import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApiApp } from "../server/app";
import {
  closeDatabase,
  connectToDatabase,
  getCollections
} from "../server/db/client";
import { createContactSchema } from "../client/shared/schemas";

const app = createApiApp();
const testEmail = `contact_test_${Date.now()}_${Math.random()
  .toString(36)
  .slice(2, 7)}@example.com`;
const createdTicketIds: string[] = [];

describe("Contact Support API & Schema", () => {
  beforeAll(async () => {
    await connectToDatabase();
  });

  afterAll(async () => {
    try {
      if (createdTicketIds.length > 0) {
        const { contacts } = await getCollections();
        await contacts.deleteMany({ ticketId: { $in: createdTicketIds } });
      }
    } finally {
      await closeDatabase();
    }
  });

  it("rejects invalid payloads and operator objects in createContactSchema", () => {
    const invalidEmail = createContactSchema.safeParse({
      fullName: "Aarav Sharma",
      email: "invalid-email",
      category: "audio_setup",
      priority: "standard",
      subject: "Earbud capture question",
      message: "Need help configuring Meet tab loopback audio."
    });
    expect(invalidEmail.success).toBe(false);

    const operatorInjection = createContactSchema.safeParse({
      fullName: { $gt: "" },
      email: "user@example.com",
      category: "general_inquiry",
      priority: "standard",
      subject: "Test",
      message: "Testing operator blocking on strict schema."
    });
    expect(operatorInjection.success).toBe(false);

    const shortMessage = createContactSchema.safeParse({
      fullName: "Aarav",
      email: "user@example.com",
      category: "bug_report",
      priority: "urgent_today",
      subject: "Audio bug",
      message: "Too short"
    });
    expect(shortMessage.success).toBe(false);
  });

  it("returns 400 VALIDATION_ERROR for malformed POST /api/contact payloads", async () => {
    const res = await request(app).post("/api/contact").send({
      fullName: "A",
      email: "bad-email",
      category: "unknown_cat",
      priority: "standard",
      subject: "Hi",
      message: "short"
    });

    expect(res.status).toBe(400);
    expect(res.body.ok).toBe(false);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });

  it("persists valid contact inquiry in contacts collection and returns ticketId", async () => {
    const res = await request(app).post("/api/contact").send({
      fullName: "Neha Kulkarni",
      email: testEmail.toUpperCase(),
      category: "audio_setup",
      priority: "urgent_today",
      subject: "Bluetooth earbud loopback audio check before Meta round",
      message:
        "Can you confirm the exact Chrome tab-audio checkbox steps when using AirPods during a Google Meet panel?",
      pageSource: "/contact"
    });

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(res.body.contact).toBeDefined();
    expect(res.body.contact.ticketId).toMatch(/^QR-[A-F0-9]{8}$/);
    expect(res.body.contact.email).toBe(testEmail.toLowerCase());
    expect(res.body.contact.category).toBe("audio_setup");
    expect(res.body.contact.priority).toBe("urgent_today");
    expect(res.body.contact.status).toBe("open");

    createdTicketIds.push(res.body.contact.ticketId);

    const { contacts } = await getCollections();
    const persisted = (await contacts.findOne({
      ticketId: res.body.contact.ticketId
    })) as Record<string, unknown> | null;

    expect(persisted).not.toBeNull();
    expect(persisted?.fullName).toBe("Neha Kulkarni");
    expect(persisted?.email).toBe(testEmail.toLowerCase());
    expect(persisted?.category).toBe("audio_setup");
    expect(persisted?.priority).toBe("urgent_today");
    expect(persisted?.status).toBe("open");
    expect(persisted?.pageSource).toBe("/contact");
  });
});

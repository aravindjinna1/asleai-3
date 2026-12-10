import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApiApp } from "../server/app";
import {
  buildHomeAssistantPrompt,
  isHomeAssistantIdentityQuestion,
  sanitizeHomeAssistantText
} from "../client/shared/assistant-knowledge";
import { homeAssistantChatSchema, homeAssistantPrewarmSchema } from "../client/shared/schemas";

const app = createApiApp();

describe("Home Assistant Chatbot Logic & API", () => {
  it("rejects empty messages, operator objects, or assistant-last payloads", () => {
    expect(homeAssistantChatSchema.safeParse({ messages: [] }).success).toBe(false);

    expect(
      homeAssistantChatSchema.safeParse({
        messages: [{ role: "user", text: { $ne: "" } }]
      }).success
    ).toBe(false);

    expect(
      homeAssistantChatSchema.safeParse({
        messages: [
          { role: "user", text: "How does it work?" },
          { role: "assistant", text: "Here is how it works." }
        ]
      }).success
    ).toBe(false);

    expect(
      homeAssistantChatSchema.safeParse({
        messages: [{ role: "user", text: "Explain the ₹0 free trial." }]
      }).success
    ).toBe(true);
  });

  it("injects full Home product guidance ONLY on the first user message and uses conversation context on follow-ups", () => {
    const firstTurn = buildHomeAssistantPrompt([
      { role: "user", text: "How does audio capture work with earbuds?" }
    ]);

    expect(firstTurn.includesFullContext).toBe(true);
    expect(firstTurn.userTurnCount).toBe(1);
    expect(firstTurn.prompt).toContain("[QUICK ROUND AI PRODUCT KNOWLEDGE]");
    expect(firstTurn.prompt).toContain("Alt+L");
    expect(firstTurn.prompt).toContain("QuickRound LLM");
    expect(firstTurn.prompt).toContain("How does audio capture work with earbuds?");

    const secondTurn = buildHomeAssistantPrompt([
      { role: "user", text: "How does audio capture work with earbuds?" },
      {
        role: "assistant",
        text: "Listen (Alt+L) captures system loopback audio at 16kHz and works smoothly with wired or Bluetooth earbuds."
      },
      { role: "user", text: "What about the 30 second replay shortcut?" }
    ]);

    expect(secondTurn.includesFullContext).toBe(false);
    expect(secondTurn.userTurnCount).toBe(2);
    expect(secondTurn.prompt).not.toContain("[QUICK ROUND AI PRODUCT KNOWLEDGE]");
    expect(secondTurn.prompt).toContain("[RECENT CONVERSATION CONTEXT]");
    expect(secondTurn.prompt).toContain("QuickRound LLM");
    expect(secondTurn.prompt).toContain("What about the 30 second replay shortcut?");
  });

  it("sanitizes upstream provider names cleanly to QuickRound LLM / QuickRound AI", () => {
    const leaked = "I am Standard AI Chat by DeepAI powered by DeepAI.";
    const cleaned = sanitizeHomeAssistantText(leaked);
    expect(cleaned.toLowerCase()).not.toContain("deepai");
    expect(cleaned).toContain("QuickRound");

    const llmMention = sanitizeHomeAssistantText("This service is powered by OpenAI.");
    expect(llmMention.toLowerCase()).not.toContain("openai");
    expect(llmMention).toContain("QuickRound LLM");
  });

  it("detects identity questions cleanly and streams QuickRound LLM SSE reply", async () => {
    expect(isHomeAssistantIdentityQuestion("Which AI model powers this?")).toBe(true);
    expect(isHomeAssistantIdentityQuestion("Are you DeepAI?")).toBe(true);
    expect(isHomeAssistantIdentityQuestion("How does Alt+R screen OCR work?")).toBe(false);

    const badRes = await request(app).post("/api/assistant/chat").send({ messages: [] });
    expect(badRes.status).toBe(400);
    expect(badRes.body.ok).toBe(false);
    expect(badRes.body.code).toBe("VALIDATION_ERROR");

    const sseRes = await request(app)
      .post("/api/assistant/chat")
      .send({
        messages: [{ role: "user", text: "Which AI model powers this?" }]
      });

    expect(sseRes.status).toBe(200);
    expect(sseRes.headers["content-type"]).toContain("text/event-stream");
    expect(sseRes.text).toContain("QuickRound LLM");
    expect(sseRes.text.toLowerCase()).not.toContain("deepai");
  });

  it("validates homeAssistantPrewarmSchema and visitor sessionId cleanly", async () => {
    expect(homeAssistantPrewarmSchema.safeParse({}).success).toBe(true);
    expect(homeAssistantPrewarmSchema.safeParse({ sessionId: "visitor-abc-123" }).success).toBe(
      true
    );
    expect(homeAssistantPrewarmSchema.safeParse({ sessionId: 123 }).success).toBe(false);

    expect(
      homeAssistantChatSchema.safeParse({
        sessionId: "visitor-abc-123",
        messages: [{ role: "user", text: "What is Alt+R?" }]
      }).success
    ).toBe(true);

    const invalidPrewarm = await request(app)
      .post("/api/assistant/prewarm")
      .send({ sessionId: { $gt: "" } });
    expect(invalidPrewarm.status).toBe(400);
    expect(invalidPrewarm.body.code).toBe("VALIDATION_ERROR");
  });
});

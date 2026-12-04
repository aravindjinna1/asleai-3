import type { Request, Response } from "express";
import { getDbStatus } from "../db/client";
import { getUserApiKeysRepo, saveUserApiKeysRepo } from "../db/users.repo";
import {
  getUserTemplateSettingsRepo,
  saveUserTemplateSettingsRepo
} from "../db/templates.repo";
import { ANSWER_STYLES, DEFAULT_INTERVIEW_TEMPLATE } from "../../shared/interview-helpers";
import { getConfiguredBrowserDisplayName } from "../services/ai-providers.service";
import type { ApiKeysMap } from "../../shared/types";

const TEMPLATE_FIELD_KEYS = [
  "role",
  "experience",
  "techStack",
  "companyName",
  "keyDetails",
  "resumeText",
  "jobDescription",
  "customTemplate",
  "answerStyle",
  "preferredBrowser",
  "interviewMode",
  "autoSendOnSilence",
  "contextWindowEnabled",
  "teleprompterMode",
  "autoFallbackEnabled",
  "regionSelectBeforeOcr",
  "compactMode"
] as const;

export async function getSettingsController(req: Request, res: Response): Promise<void> {
  const [userKeys, templateSettings] = await Promise.all([
    getUserApiKeysRepo(req.user!.userId),
    getUserTemplateSettingsRepo(req.user!.userId)
  ]);

  res.json({
    apiKeys: userKeys,
    templateSettings,
    answerStyles: Object.values(ANSWER_STYLES).map(({ id, label, shortLabel, description }) => ({
      id,
      label,
      shortLabel,
      description
    })),
    geminiKeySet: Boolean(userKeys.gemini),
    deepaiKeySet: Boolean(userKeys.deepai),
    chatgptKeySet: Boolean(userKeys.chatgpt),
    deepseekKeySet: Boolean(userKeys.deepseek),
    perplexityKeySet: Boolean(userKeys.perplexity),
    duckaiKeySet: Boolean(userKeys.duckai),
    claudeKeySet: Boolean(userKeys.claude),
    defaultInterviewTemplate: DEFAULT_INTERVIEW_TEMPLATE,
    db: getDbStatus(),
    configuredBrowser: getConfiguredBrowserDisplayName()
  });
}

export async function saveSettingsController(req: Request, res: Response): Promise<void> {
  const body = (req.body || {}) as Record<string, unknown>;
  const hasApiKeyUpdate = Boolean(
    (body.apiKeys && typeof body.apiKeys === "object") ||
      body.geminiKey !== undefined ||
      body.deepaiKey !== undefined ||
      body.chatgptKey !== undefined ||
      body.deepseekKey !== undefined ||
      body.perplexityKey !== undefined ||
      body.duckaiKey !== undefined ||
      body.claudeKey !== undefined
  );

  let savedKeys: ApiKeysMap;
  if (hasApiKeyUpdate) {
    const incomingKeys: Partial<ApiKeysMap> =
      body.apiKeys && typeof body.apiKeys === "object"
        ? { ...(body.apiKeys as Partial<ApiKeysMap>) }
        : {};
    if (body.geminiKey !== undefined) incomingKeys.gemini = String(body.geminiKey);
    if (body.deepaiKey !== undefined) incomingKeys.deepai = String(body.deepaiKey);
    if (body.chatgptKey !== undefined) incomingKeys.chatgpt = String(body.chatgptKey);
    if (body.deepseekKey !== undefined) incomingKeys.deepseek = String(body.deepseekKey);
    if (body.perplexityKey !== undefined) incomingKeys.perplexity = String(body.perplexityKey);
    if (body.duckaiKey !== undefined) incomingKeys.duckai = String(body.duckaiKey);
    if (body.claudeKey !== undefined) incomingKeys.claude = String(body.claudeKey);
    savedKeys = await saveUserApiKeysRepo(req.user!.userId, incomingKeys);
  } else {
    savedKeys = await getUserApiKeysRepo(req.user!.userId);
  }

  const hasTemplateUpdate = Boolean(
    (body.templateSettings && typeof body.templateSettings === "object") ||
      TEMPLATE_FIELD_KEYS.some((k) => body[k] !== undefined)
  );

  const savedTemplate = hasTemplateUpdate
    ? await saveUserTemplateSettingsRepo(req.user!.userId, {
        ...((body.templateSettings as Record<string, unknown>) || {}),
        ...Object.fromEntries(
          TEMPLATE_FIELD_KEYS.filter((k) => body[k] !== undefined).map((k) => [k, body[k]])
        )
      })
    : await getUserTemplateSettingsRepo(req.user!.userId);

  res.json({
    success: true,
    apiKeys: savedKeys,
    templateSettings: savedTemplate,
    message: "Your settings and interview template have been saved to MongoDB."
  });
}

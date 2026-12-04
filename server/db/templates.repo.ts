import { ObjectId } from "mongodb";
import { getCollections } from "./client";
import { DEFAULT_INTERVIEW_TEMPLATE, getAnswerStylePreset } from "../../shared/interview-helpers";
import { normalizeBrowserId } from "../../shared/providers";
import type { TemplateSettings } from "../../shared/types";

export function normalizeTemplateSettings(doc: Record<string, unknown> = {}): TemplateSettings {
  const preset = getAnswerStylePreset(doc.answerStyle as string | undefined);
  return {
    role: String(doc.role || "").trim().slice(0, 120),
    experience: String(doc.experience || "").trim().slice(0, 80),
    techStack: String(doc.techStack || "").trim().slice(0, 400),
    companyName: String(doc.companyName || "").trim().slice(0, 120),
    keyDetails: String(doc.keyDetails || "").trim().slice(0, 1500),
    resumeText: String(doc.resumeText || "").trim().slice(0, 10000),
    jobDescription: String(doc.jobDescription || "").trim().slice(0, 6000),
    customTemplate: String(doc.customTemplate || "").trim().slice(0, 6000),
    answerStyle: preset.id,
    preferredBrowser: normalizeBrowserId(doc.preferredBrowser),
    interviewMode: doc.interviewMode === undefined ? true : Boolean(doc.interviewMode),
    autoSendOnSilence: Boolean(doc.autoSendOnSilence),
    contextWindowEnabled:
      doc.contextWindowEnabled === undefined ? true : Boolean(doc.contextWindowEnabled),
    teleprompterMode: Boolean(doc.teleprompterMode),
    autoFallbackEnabled: Boolean(doc.autoFallbackEnabled),
    regionSelectBeforeOcr: Boolean(doc.regionSelectBeforeOcr),
    compactMode: Boolean(doc.compactMode),
    updatedAt: (doc.updatedAt as Date | string | null) || null
  };
}

export async function getUserTemplateSettingsRepo(userId: string): Promise<TemplateSettings> {
  if (!ObjectId.isValid(userId)) return normalizeTemplateSettings({});
  const { templates } = await getCollections();
  const doc = await templates.findOne({ userId: new ObjectId(userId) });
  return normalizeTemplateSettings((doc as Record<string, unknown>) || {});
}

export async function saveUserTemplateSettingsRepo(
  userId: string,
  incoming: Record<string, unknown> = {}
): Promise<TemplateSettings> {
  const existing = await getUserTemplateSettingsRepo(userId);
  const pick = <K extends keyof TemplateSettings>(key: K) =>
    incoming[key as string] !== undefined ? incoming[key as string] : existing[key];

  const merged = normalizeTemplateSettings({
    role: pick("role"),
    experience: pick("experience"),
    techStack: pick("techStack"),
    companyName: pick("companyName"),
    keyDetails: pick("keyDetails"),
    resumeText: pick("resumeText"),
    jobDescription: pick("jobDescription"),
    customTemplate: pick("customTemplate"),
    answerStyle: pick("answerStyle"),
    preferredBrowser: pick("preferredBrowser"),
    interviewMode: pick("interviewMode"),
    autoSendOnSilence: pick("autoSendOnSilence"),
    contextWindowEnabled: pick("contextWindowEnabled"),
    teleprompterMode: pick("teleprompterMode"),
    autoFallbackEnabled: pick("autoFallbackEnabled"),
    regionSelectBeforeOcr: pick("regionSelectBeforeOcr"),
    compactMode: pick("compactMode")
  });

  if (merged.customTemplate === DEFAULT_INTERVIEW_TEMPLATE.trim()) {
    merged.customTemplate = "";
  }

  const { templates } = await getCollections();
  const now = new Date();
  const uid = new ObjectId(userId);

  await templates.updateOne(
    { userId: uid },
    {
      $set: {
        role: merged.role,
        experience: merged.experience,
        techStack: merged.techStack,
        companyName: merged.companyName,
        keyDetails: merged.keyDetails,
        resumeText: merged.resumeText,
        jobDescription: merged.jobDescription,
        customTemplate: merged.customTemplate,
        answerStyle: merged.answerStyle,
        preferredBrowser: merged.preferredBrowser,
        interviewMode: merged.interviewMode,
        autoSendOnSilence: merged.autoSendOnSilence,
        contextWindowEnabled: merged.contextWindowEnabled,
        teleprompterMode: merged.teleprompterMode,
        autoFallbackEnabled: merged.autoFallbackEnabled,
        regionSelectBeforeOcr: merged.regionSelectBeforeOcr,
        compactMode: merged.compactMode,
        updatedAt: now
      },
      $setOnInsert: {
        userId: uid,
        createdAt: now
      }
    },
    { upsert: true }
  );

  return { ...merged, updatedAt: now };
}

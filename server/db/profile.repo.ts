import { ObjectId } from "mongodb";
import { getCollections } from "./client";
import {
  docToPaymentItem,
  docToSubscriptionItem,
  ensurePricingCardsSeeded,
  getProductConfigRepo,
  listPricingCardsRepo
} from "./admin.repo";
import { getDetailedChatAnalyticsRepo } from "./chats.repo";
import { getUserTemplateSettingsRepo } from "./templates.repo";
import { getUserUsageTimerStateRepo } from "./usage-timer.repo";
import {
  findUserRecordById,
  getUserApiKeysRepo,
  toPublicUser,
  updateUserPassword,
  type UserRecord
} from "./users.repo";
import {
  hashPasswordArgon2id,
  verifyPasswordWithLegacySupport
} from "../services/auth.service";
import {
  buildDailyUsageSeries,
  buildProviderUsagePoints,
  buildUsageActivityMix,
  toUtcDateKey,
  type RawDailyUsageBucket
} from "../../shared/analytics";
import {
  computeSubscriptionWindow,
  computeUsageProgress,
  type UserProfileDashboardPayload
} from "../../shared/profile";
import type { ApiKeysMap } from "../../shared/types";
import type { SubscriptionRecordItem } from "../../shared/admin";
import { BadRequestError, NotFoundError } from "../utils/errors";

export async function incrementUserUsageRepo(
  userId: string,
  delta: {
    listenSeconds?: number;
    ocrReads?: number;
    audioTranscriptions?: number;
    atDate?: Date;
  }
): Promise<void> {
  if (!userId || !ObjectId.isValid(userId)) return;
  const listenSec = Math.max(0, Number(delta.listenSeconds || 0));
  const ocrReads = Math.max(0, Math.trunc(Number(delta.ocrReads || 0)));
  const audioTranscriptions = Math.max(0, Math.trunc(Number(delta.audioTranscriptions || 0)));
  if (listenSec <= 0 && ocrReads <= 0 && audioTranscriptions <= 0) return;

  const { userUsage } = await getCollections();
  const now = delta.atDate instanceof Date && !Number.isNaN(delta.atDate.getTime())
    ? delta.atDate
    : new Date();
  const dateKey = toUtcDateKey(now);
  const incPayload: Record<string, number> = {};
  if (listenSec > 0) {
    const roundedListen = Math.round(listenSec * 100) / 100;
    incPayload.listenSecondsUsed = roundedListen;
    incPayload[`daily.${dateKey}.listenSeconds`] = roundedListen;
  }
  if (ocrReads > 0) {
    incPayload.ocrReadsUsed = ocrReads;
    incPayload[`daily.${dateKey}.ocrReads`] = ocrReads;
  }
  if (audioTranscriptions > 0) {
    incPayload.audioTranscriptionsCount = audioTranscriptions;
    incPayload[`daily.${dateKey}.audioTranscriptions`] = audioTranscriptions;
  }

  await userUsage.updateOne(
    { userId },
    {
      $inc: incPayload,
      $set: { lastActivityAt: now, updatedAt: now },
      $setOnInsert: { userId, createdAt: now }
    },
    { upsert: true }
  );
}

export async function getUserProfileDashboardRepo(
  userId: string
): Promise<UserProfileDashboardPayload> {
  await ensurePricingCardsSeeded();
  const userDoc = (await (async () => {
    if (!ObjectId.isValid(userId)) return null;
    const { users } = await getCollections();
    return users.findOne({ _id: new ObjectId(userId) }) as unknown as Promise<UserRecord | null>;
  })());

  if (!userDoc) {
    throw new NotFoundError("User account not found.");
  }

  const publicUser = toPublicUser(userDoc);
  const { subscriptions, payments, bookmarks, userUsage } = await getCollections();
  const idStr = String(userDoc._id);
  const emailLower = String(userDoc.email || "").trim().toLowerCase();
  const idVariants = ObjectId.isValid(idStr) ? [new ObjectId(idStr), idStr] : [idStr];

  const [
    subRows,
    paymentRows,
    usageDoc,
    chatAnalytics,
    bookmarkCount,
    allPlans,
    productConfig,
    templateSettings,
    apiKeys,
    usageTimer
  ] = await Promise.all([
    subscriptions
      .find({ $or: [{ userId: idStr }, { userEmail: emailLower }] })
      .sort({ updatedAt: -1 })
      .toArray(),
    payments
      .find({ $or: [{ userId: idStr }, { userEmail: emailLower }] })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray(),
    userUsage.findOne({ userId: idStr }) as Promise<Record<string, unknown> | null>,
    getDetailedChatAnalyticsRepo(idStr),
    bookmarks.countDocuments({ userId: { $in: idVariants } }),
    listPricingCardsRepo(true),
    getProductConfigRepo(),
    getUserTemplateSettingsRepo(idStr),
    getUserApiKeysRepo(idStr),
    getUserUsageTimerStateRepo(idStr)
  ]);

  const mappedSubs: SubscriptionRecordItem[] = subRows.map((s) =>
    docToSubscriptionItem(s as Record<string, unknown>)
  );

  // Prefer currently active/trialing subscription; otherwise latest record
  const currentSubscription =
    mappedSubs.find((s) => s.status === "active" || s.status === "trialing") ||
    mappedSubs[0] ||
    null;

  const subscriptionWindow = computeSubscriptionWindow(currentSubscription);
  const activePlan = currentSubscription
    ? allPlans.find((p) => p.id === currentSubscription.planId) || null
    : null;

  const listenSecondsUsed = Math.max(0, Number(usageDoc?.listenSecondsUsed ?? 0));
  const listenHoursUsed = Math.round((listenSecondsUsed / 3600) * 100) / 100;
  const audioTranscriptionsCount = Math.max(0, Math.trunc(Number(usageDoc?.audioTranscriptionsCount ?? 0)));
  const ocrReadsUsed = Math.max(0, Number(usageDoc?.ocrReadsUsed ?? 0));
  const usageDailyMap =
    usageDoc?.daily && typeof usageDoc.daily === "object"
      ? (usageDoc.daily as Record<string, RawDailyUsageBucket>)
      : {};

  const listenLimit = activePlan ? Number(activePlan.listenHoursLimit ?? (activePlan.isTrial ? 0.5 : 5)) : 0;
  const ocrLimit = activePlan ? Number(activePlan.ocrLimit ?? (activePlan.isTrial ? 20 : 50)) : 0;

  const savedApiKeysMask = Object.fromEntries(
    Object.entries(apiKeys).map(([k, v]) => [k, Boolean(String(v || "").trim())])
  ) as Record<keyof ApiKeysMap, boolean>;

  const dailySeries = buildDailyUsageSeries({
    days: 30,
    chatDailyMap: chatAnalytics.dailyChatMap,
    usageDailyMap
  });
  const providerBreakdown = buildProviderUsagePoints(chatAnalytics.providerRows);
  const activityMix = buildUsageActivityMix({
    totalChats: chatAnalytics.totalChats,
    audioTranscriptions: audioTranscriptionsCount,
    ocrOperations: ocrReadsUsed,
    totalBookmarks: bookmarkCount
  });

  return {
    user: {
      ...publicUser,
      lastLoginAt:
        userDoc.lastLoginAt instanceof Date
          ? userDoc.lastLoginAt.toISOString()
          : typeof userDoc.lastLoginAt === "string"
            ? userDoc.lastLoginAt
            : null,
      hasPassword: Boolean(userDoc.passwordHash && String(userDoc.passwordHash).trim())
    },
    subscription: currentSubscription,
    subscriptionWindow,
    activePlan,
    allPlans,
    usage: {
      listenSecondsUsed,
      listenHoursUsed,
      audioTranscriptionsCount,
      ocrReadsUsed,
      totalChats: chatAnalytics.totalChats,
      totalMessages: chatAnalytics.totalMessages,
      totalBookmarks: bookmarkCount,
      byProvider: chatAnalytics.providerRows.map((p) => ({
        provider: p.provider,
        count: p.chats
      })),
      lastActivityAt:
        usageDoc?.lastActivityAt instanceof Date
          ? usageDoc.lastActivityAt.toISOString()
          : typeof usageDoc?.lastActivityAt === "string"
            ? usageDoc.lastActivityAt
            : null
    },
    usageAnalytics: {
      daysRange: 30,
      totals: {
        totalChats: chatAnalytics.totalChats,
        totalMessages: chatAnalytics.totalMessages,
        audioTranscriptions: audioTranscriptionsCount,
        listenSeconds: listenSecondsUsed,
        ocrOperations: ocrReadsUsed,
        totalBookmarks: bookmarkCount
      },
      dailySeries,
      providerBreakdown,
      activityMix
    },
    quotas: {
      listenHours: computeUsageProgress(listenHoursUsed, listenLimit),
      ocrReads: computeUsageProgress(ocrReadsUsed, ocrLimit)
    },
    usageTimer,
    payments: paymentRows.map((p) => docToPaymentItem(p as Record<string, unknown>)),
    productConfig,
    templateSettings,
    savedApiKeysMask
  };
}

export async function updateUserAccountNameRepo(userId: string, fullName: string) {
  const user = await findUserRecordById(userId);
  if (!user) throw new NotFoundError("User account not found.");

  const cleanName = fullName.trim();
  const { users } = await getCollections();
  await users.updateOne(
    { _id: new ObjectId(userId) },
    { $set: { fullName: cleanName, updatedAt: new Date() } }
  );

  const updated = await findUserRecordById(userId);
  if (!updated) throw new NotFoundError("User account not found.");
  return toPublicUser(updated);
}

export async function changeUserPasswordRepo(input: {
  userId: string;
  currentPassword?: string;
  newPassword: string;
}): Promise<void> {
  if (!ObjectId.isValid(input.userId)) {
    throw new NotFoundError("User account not found.");
  }
  const { users } = await getCollections();
  const userDoc = (await users.findOne({ _id: new ObjectId(input.userId) })) as unknown as
    | UserRecord
    | null;
  if (!userDoc) throw new NotFoundError("User account not found.");

  const hasExistingPassword = Boolean(userDoc.passwordHash && String(userDoc.passwordHash).trim());
  if (hasExistingPassword) {
    if (!input.currentPassword) {
      throw new BadRequestError("Please enter your current password.");
    }
    const verifyRes = await verifyPasswordWithLegacySupport(
      input.currentPassword,
      String(userDoc.passwordHash)
    );
    if (!verifyRes.valid) {
      throw new BadRequestError("Current password is incorrect.");
    }
  }

  const nextHash = await hashPasswordArgon2id(input.newPassword);
  await updateUserPassword(userDoc._id, nextHash);
}

export async function updateUserSubscriptionAutoRenewRepo(
  userId: string,
  userEmail: string,
  autoRenew: boolean
): Promise<SubscriptionRecordItem> {
  const { subscriptions } = await getCollections();
  const emailLower = userEmail.trim().toLowerCase();
  const subRows = await subscriptions
    .find({ $or: [{ userId }, { userEmail: emailLower }] })
    .sort({ updatedAt: -1 })
    .toArray();

  if (subRows.length === 0) {
    throw new NotFoundError("No active subscription found on your account.");
  }

  const target =
    subRows.find((s) => s.status === "active" || s.status === "trialing") || subRows[0];

  await subscriptions.updateOne(
    { _id: target._id },
    { $set: { autoRenew: Boolean(autoRenew), updatedAt: new Date() } }
  );

  const updated = (await subscriptions.findOne({ _id: target._id })) as Record<string, unknown>;
  return docToSubscriptionItem(updated);
}

export async function findUserOwnedPaymentByIdRepo(
  userId: string,
  userEmail: string,
  paymentId: string
) {
  const { payments } = await getCollections();
  const query = ObjectId.isValid(paymentId) ? { _id: new ObjectId(paymentId) } : { _id: paymentId };
  const doc = (await payments.findOne(query)) as Record<string, unknown> | null;
  if (!doc) throw new NotFoundError("Invoice record not found.");

  const item = docToPaymentItem(doc);
  const ownsById = item.userId === userId;
  const ownsByEmail = item.userEmail.toLowerCase() === userEmail.trim().toLowerCase();
  if (!ownsById && !ownsByEmail) {
    throw new NotFoundError("Invoice record not found.");
  }
  return item;
}

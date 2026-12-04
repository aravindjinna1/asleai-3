import { ObjectId } from "mongodb";
import { getCollections } from "./client";
import type { ApiKeysMap, PublicUser } from "../../shared/types";
import { API_KEY_PROVIDERS } from "../../shared/providers";
import {
  isStrictAdminEmail,
  type UserAccountRole,
  type UserAccountStatus
} from "../../shared/admin";
import {
  createDefaultUsageTimerDoc,
  type UserUsageTimerDoc
} from "../../shared/usage-timer";

export interface UserRecord {
  _id: unknown;
  fullName: string;
  email: string;
  passwordHash?: string | null;
  emailVerified?: boolean;
  authProvider?: "local" | "google";
  firebaseUid?: string;
  avatarUrl?: string;
  role?: UserAccountRole;
  status?: UserAccountStatus;
  suspendReason?: string;
  suspendedAt?: Date | null;
  betaFeatures?: string[];
  apiKeys?: Partial<ApiKeysMap>;
  usageTimer?: UserUsageTimerDoc;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt?: Date;
}

export function resolveEffectiveUserRole(email: string, storedRole?: unknown): UserAccountRole {
  if (isStrictAdminEmail(email)) return "admin";
  if (
    storedRole === "beta_tester" ||
    storedRole === "vip" ||
    storedRole === "moderator" ||
    storedRole === "user"
  ) {
    return storedRole;
  }
  return "user";
}

export function toPublicUser(user: UserRecord): PublicUser {
  const isAdmin = isStrictAdminEmail(user.email);
  return {
    id: String(user._id),
    fullName: user.fullName,
    email: user.email,
    emailVerified: user.emailVerified ?? false,
    ...(user.authProvider ? { authProvider: user.authProvider } : {}),
    ...(user.avatarUrl ? { avatarUrl: user.avatarUrl } : {}),
    role: resolveEffectiveUserRole(user.email, user.role),
    isAdmin,
    status: user.status === "suspended" ? "suspended" : "active",
    betaFeatures: Array.isArray(user.betaFeatures) ? user.betaFeatures : [],
    createdAt: user.createdAt
  };
}

export function normalizeUserApiKeys(raw: Partial<Record<string, unknown>> = {}): ApiKeysMap {
  const cleaned = {} as ApiKeysMap;
  for (const key of API_KEY_PROVIDERS) {
    const val = raw[key];
    cleaned[key] = typeof val === "string" ? val.trim() : "";
  }
  return cleaned;
}

function toIdQuery(id: string): unknown {
  return ObjectId.isValid(id) ? new ObjectId(id) : id;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  const { users } = await getCollections();
  const exact = (await users.findOne({ email })) as unknown as UserRecord | null;
  if (exact) return exact;
  const trimmed = String(email || "").trim();
  if (!trimmed) return null;
  return (await users.findOne({
    email: { $regex: `^${escapeRegex(trimmed)}$`, $options: "i" }
  })) as unknown as UserRecord | null;
}

export async function findUserByFirebaseUid(firebaseUid: string): Promise<UserRecord | null> {
  const cleanUid = String(firebaseUid || "").trim();
  if (!cleanUid) return null;
  const { users } = await getCollections();
  return (await users.findOne({ firebaseUid: cleanUid })) as unknown as UserRecord | null;
}

export async function findUserRecordById(userId: string): Promise<UserRecord | null> {
  if (!ObjectId.isValid(userId)) return null;
  const { users } = await getCollections();
  return (await users.findOne(
    { _id: new ObjectId(userId) },
    { projection: { passwordHash: 0 } }
  )) as unknown as UserRecord | null;
}

export async function findUserById(userId: string): Promise<PublicUser | null> {
  const user = await findUserRecordById(userId);
  if (!user) return null;
  return toPublicUser(user);
}

export async function insertUser(doc: {
  fullName: string;
  email: string;
  passwordHash: string;
}): Promise<PublicUser> {
  const { users } = await getCollections();
  const now = new Date();
  const isAdmin = isStrictAdminEmail(doc.email);
  const role: UserAccountRole = isAdmin ? "admin" : "user";
  const res = await users.insertOne({
    fullName: doc.fullName,
    email: doc.email,
    passwordHash: doc.passwordHash,
    emailVerified: false,
    authProvider: "local",
    role,
    status: "active",
    betaFeatures: [],
    usageTimer: createDefaultUsageTimerDoc(now.toISOString()),
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now
  });
  return {
    id: String(res.insertedId),
    fullName: doc.fullName,
    email: doc.email,
    emailVerified: false,
    authProvider: "local",
    role,
    isAdmin,
    status: "active",
    betaFeatures: [],
    createdAt: now
  };
}

export async function upsertGoogleUserRepo(input: {
  firebaseUid: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
}): Promise<{ user: PublicUser; isNewUser: boolean; suspended: boolean; suspendReason?: string }> {
  const { users } = await getCollections();
  const now = new Date();
  const cleanEmail = String(input.email || "").trim().toLowerCase();
  const cleanName = String(input.fullName || "").trim() || "Google User";
  const isAdmin = isStrictAdminEmail(cleanEmail);

  let existing = await findUserByFirebaseUid(input.firebaseUid);
  if (!existing) {
    existing = await findUserByEmail(cleanEmail);
  }

  if (existing) {
    if (existing.status === "suspended" && !isAdmin) {
      return {
        user: toPublicUser(existing),
        isNewUser: false,
        suspended: true,
        suspendReason: existing.suspendReason
      };
    }

    const effectiveRole = resolveEffectiveUserRole(cleanEmail, existing.role);
    const updateSet: Record<string, unknown> = {
      firebaseUid: input.firebaseUid,
      emailVerified: true,
      role: effectiveRole,
      lastLoginAt: now,
      updatedAt: now
    };
    if (!existing.fullName || !existing.fullName.trim()) {
      updateSet.fullName = cleanName;
    }
    if (input.avatarUrl) {
      updateSet.avatarUrl = input.avatarUrl;
    }
    if (!existing.authProvider) {
      updateSet.authProvider = existing.passwordHash ? "local" : "google";
    }

    await users.updateOne({ _id: existing._id }, { $set: updateSet });
    const updated: UserRecord = {
      ...existing,
      fullName: (updateSet.fullName as string) || existing.fullName,
      emailVerified: true,
      role: effectiveRole,
      firebaseUid: input.firebaseUid,
      avatarUrl: input.avatarUrl || existing.avatarUrl,
      authProvider:
        (updateSet.authProvider as "local" | "google") || existing.authProvider || "google"
    };
    return { user: toPublicUser(updated), isNewUser: false, suspended: false };
  }

  const role: UserAccountRole = isAdmin ? "admin" : "user";
  const res = await users.insertOne({
    fullName: cleanName,
    email: cleanEmail,
    passwordHash: "",
    emailVerified: true,
    authProvider: "google",
    firebaseUid: input.firebaseUid,
    avatarUrl: input.avatarUrl || "",
    role,
    status: "active",
    betaFeatures: [],
    usageTimer: createDefaultUsageTimerDoc(now.toISOString()),
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now
  });

  return {
    isNewUser: true,
    suspended: false,
    user: {
      id: String(res.insertedId),
      fullName: cleanName,
      email: cleanEmail,
      emailVerified: true,
      authProvider: "google",
      role,
      isAdmin,
      status: "active",
      betaFeatures: [],
      ...(input.avatarUrl ? { avatarUrl: input.avatarUrl } : {}),
      createdAt: now
    }
  };
}

export async function updateUserLoginMeta(
  userId: unknown,
  upgradedPasswordHash?: string
): Promise<void> {
  const { users } = await getCollections();
  const updateSet: Record<string, unknown> = { lastLoginAt: new Date() };
  if (upgradedPasswordHash) {
    updateSet.passwordHash = upgradedPasswordHash;
    updateSet.updatedAt = new Date();
  }
  await users.updateOne({ _id: userId }, { $set: updateSet });
}

export async function updateUserPassword(userId: unknown, passwordHash: string): Promise<void> {
  const { users } = await getCollections();
  const now = new Date();
  await users.updateOne(
    { _id: userId },
    { $set: { passwordHash, updatedAt: now } }
  );
}

export async function getUserApiKeysRepo(userId: string): Promise<ApiKeysMap> {
  if (!ObjectId.isValid(userId)) return normalizeUserApiKeys({});
  const { users } = await getCollections();
  const user = (await users.findOne(
    { _id: toIdQuery(userId) },
    { projection: { apiKeys: 1 } }
  )) as unknown as { apiKeys?: Partial<ApiKeysMap> } | null;
  return normalizeUserApiKeys(user?.apiKeys || {});
}

export async function saveUserApiKeysRepo(
  userId: string,
  incomingKeys: Partial<ApiKeysMap>
): Promise<ApiKeysMap> {
  const existing = await getUserApiKeysRepo(userId);
  const merged = { ...existing };
  for (const key of API_KEY_PROVIDERS) {
    if (incomingKeys[key] !== undefined) {
      merged[key] = String(incomingKeys[key] || "").trim();
    }
  }
  const { users } = await getCollections();
  await users.updateOne(
    { _id: toIdQuery(userId) },
    { $set: { apiKeys: merged, updatedAt: new Date() } }
  );
  return merged;
}

import crypto from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import * as argon2 from "@node-rs/argon2";
import { ObjectId } from "mongodb";
import { getConfig } from "../config/env";
import { getCollections } from "../db/client";
import {
  findUserByEmail,
  findUserById,
  insertUser,
  toPublicUser,
  updateUserLoginMeta,
  updateUserPassword,
  upsertGoogleUserRepo
} from "../db/users.repo";
import { verifyFirebaseIdToken } from "./firebase-auth.service";
import { getProductConfigRepo } from "../db/admin.repo";
import { isStrictAdminEmail } from "../../shared/admin";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  UnauthorizedError
} from "../utils/errors";
import type { PublicUser } from "../../shared/types";

const RESET_EXPIRY_MINUTES = 30;
const REFRESH_EXPIRY_DAYS_DEFAULT = 7;
const REFRESH_EXPIRY_DAYS_REMEMBER = 7;

const ARGON2_OPTIONS: argon2.Options = {
  algorithm: argon2.Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1
};

export function normalizeEmail(email: unknown): string {
  return String(email || "").trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
}

export function isValidPassword(password: unknown): password is string {
  return typeof password === "string" && password.length > 6;
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(String(rawToken || "")).digest("hex");
}

export async function hashPasswordArgon2id(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

export async function verifyPasswordWithLegacySupport(
  password: string,
  storedHash: string
): Promise<{ valid: boolean; needsRehash: boolean }> {
  if (!storedHash || typeof storedHash !== "string") {
    return { valid: false, needsRehash: false };
  }
  if (storedHash.startsWith("$argon2")) {
    try {
      const valid = await argon2.verify(storedHash, password);
      return { valid, needsRehash: false };
    } catch {
      return { valid: false, needsRehash: false };
    }
  }
  // Legacy bcryptjs hash ($2a$, $2b$, $2y$)
  try {
    const valid = await bcrypt.compare(password, storedHash);
    return { valid, needsRehash: valid };
  } catch {
    return { valid: false, needsRehash: false };
  }
}

export function signAccessToken(user: Pick<PublicUser, "id" | "email" | "fullName">, rememberMe = false): string {
  const cfg = getConfig();
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      fullName: user.fullName
    },
    cfg.jwtSecret,
    { expiresIn: rememberMe ? "7d" : "4h" }
  );
}

export async function issueRefreshToken(
  userId: string,
  rememberMe = false
): Promise<{ refreshToken: string; expiresAt: Date }> {
  const { refreshTokens } = await getCollections();
  const rawToken = crypto.randomBytes(40).toString("hex");
  const tokenHash = hashToken(rawToken);
  const days = rememberMe ? REFRESH_EXPIRY_DAYS_REMEMBER : REFRESH_EXPIRY_DAYS_DEFAULT;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  await refreshTokens.insertOne({
    userId: ObjectId.isValid(userId) ? new ObjectId(userId) : userId,
    tokenHash,
    rememberMe,
    revoked: false,
    createdAt: now,
    expiresAt
  });

  return { refreshToken: rawToken, expiresAt };
}

export async function rotateRefreshToken(rawRefreshToken: string): Promise<{
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  rememberMe: boolean;
}> {
  if (!rawRefreshToken || !rawRefreshToken.trim()) {
    throw new UnauthorizedError("Refresh token missing.", "INVALID_REFRESH_TOKEN");
  }
  const { refreshTokens } = await getCollections();
  const tokenHash = hashToken(rawRefreshToken.trim());
  const doc = (await refreshTokens.findOne({
    tokenHash,
    revoked: false,
    expiresAt: { $gt: new Date() }
  })) as { _id: unknown; userId: unknown; rememberMe?: boolean } | null;

  if (!doc) {
    throw new UnauthorizedError("Session expired. Please sign in again.", "INVALID_REFRESH_TOKEN");
  }

  await refreshTokens.updateOne(
    { _id: doc._id },
    { $set: { revoked: true, rotatedAt: new Date() } }
  );

  const user = await findUserById(String(doc.userId));
  if (!user) {
    throw new UnauthorizedError("User account not found.", "USER_NOT_FOUND");
  }
  if (user.status === "suspended" && !isStrictAdminEmail(user.email)) {
    throw new ForbiddenError(
      "Your account has been suspended. Please contact support.",
      "ACCOUNT_SUSPENDED"
    );
  }

  const rememberMe = Boolean(doc.rememberMe);
  const accessToken = signAccessToken(user, rememberMe);
  const { refreshToken } = await issueRefreshToken(user.id, rememberMe);

  return { user, accessToken, refreshToken, rememberMe };
}

export async function revokeRefreshToken(rawRefreshToken: string | null): Promise<void> {
  if (!rawRefreshToken) return;
  try {
    const { refreshTokens } = await getCollections();
    await refreshTokens.updateOne(
      { tokenHash: hashToken(rawRefreshToken.trim()) },
      { $set: { revoked: true, revokedAt: new Date() } }
    );
  } catch {
    // Best effort
  }
}

export async function registerUserService(input: {
  fullName: string;
  email: string;
  password: string;
  rememberMe?: boolean;
}): Promise<{ user: PublicUser; token: string; refreshToken: string; rememberMe: boolean }> {
  const cleanName = String(input.fullName || "").trim();
  const cleanEmail = normalizeEmail(input.email);

  if (cleanName.length < 2) {
    throw new BadRequestError("Full name must be at least 2 characters.");
  }
  if (!isValidEmail(cleanEmail)) {
    throw new BadRequestError("Please enter a valid email address.");
  }
  if (!isValidPassword(input.password)) {
    throw new BadRequestError("Password must be more than 6 characters (minimum 7 characters).");
  }

  const productCfg = await getProductConfigRepo();
  if (!productCfg.features.publicRegistrationEnabled && !isStrictAdminEmail(cleanEmail)) {
    throw new ForbiddenError(
      "New account registrations are temporarily paused by the administrator.",
      "REGISTRATION_DISABLED"
    );
  }

  const existing = await findUserByEmail(cleanEmail);
  if (existing) {
    throw new ConflictError("An account with this email already exists. Please log in instead.");
  }

  const passwordHash = await hashPasswordArgon2id(input.password);
  const user = await insertUser({
    fullName: cleanName,
    email: cleanEmail,
    passwordHash
  });

  const rememberMe = input.rememberMe !== false;
  const token = signAccessToken(user, rememberMe);
  const { refreshToken } = await issueRefreshToken(user.id, rememberMe);

  return { user, token, refreshToken, rememberMe };
}

export async function loginUserService(input: {
  email: string;
  password: string;
  rememberMe?: boolean;
}): Promise<{ user: PublicUser; token: string; refreshToken: string; rememberMe: boolean }> {
  const cleanEmail = normalizeEmail(input.email);
  if (!isValidEmail(cleanEmail) || !input.password) {
    throw new BadRequestError("Please enter both a valid email and password.");
  }

  const user = await findUserByEmail(cleanEmail);
  if (!user) {
    throw new UnauthorizedError("Invalid email or password.", "INVALID_CREDENTIALS");
  }

  if (user.status === "suspended" && !isStrictAdminEmail(user.email)) {
    throw new ForbiddenError(
      user.suspendReason
        ? `Your account has been suspended: ${user.suspendReason}`
        : "Your account has been suspended. Please contact support.",
      "ACCOUNT_SUSPENDED"
    );
  }

  if (!user.passwordHash) {
    throw new UnauthorizedError(
      "This account uses Google Sign-In. Click 'Continue with Google' or use Forgot Password to set a password.",
      "GOOGLE_AUTH_ONLY"
    );
  }

  const check = await verifyPasswordWithLegacySupport(String(input.password), user.passwordHash);
  if (!check.valid) {
    throw new UnauthorizedError("Invalid email or password.", "INVALID_CREDENTIALS");
  }

  let upgradedHash: string | undefined;
  if (check.needsRehash) {
    upgradedHash = await hashPasswordArgon2id(String(input.password));
  }
  await updateUserLoginMeta(user._id, upgradedHash);

  const publicUser = toPublicUser(user);
  const rememberMe = Boolean(input.rememberMe);
  const token = signAccessToken(publicUser, rememberMe);
  const { refreshToken } = await issueRefreshToken(publicUser.id, rememberMe);

  return { user: publicUser, token, refreshToken, rememberMe };
}

export async function googleAuthService(input: {
  idToken: string;
  rememberMe?: boolean;
}): Promise<{
  user: PublicUser;
  token: string;
  refreshToken: string;
  rememberMe: boolean;
  isNewUser: boolean;
}> {
  const verified = await verifyFirebaseIdToken(input.idToken);
  const productCfg = await getProductConfigRepo();
  if (!productCfg.features.googleOAuthEnabled && !isStrictAdminEmail(verified.email)) {
    throw new ForbiddenError(
      "Google Sign-In is temporarily disabled by the administrator.",
      "GOOGLE_AUTH_DISABLED"
    );
  }
  const { user, isNewUser, suspended, suspendReason } = await upsertGoogleUserRepo({
    firebaseUid: verified.uid,
    email: verified.email,
    fullName: verified.fullName,
    avatarUrl: verified.avatarUrl
  });

  if (suspended && !isStrictAdminEmail(user.email)) {
    throw new ForbiddenError(
      suspendReason
        ? `Your account has been suspended: ${suspendReason}`
        : "Your account has been suspended. Please contact support.",
      "ACCOUNT_SUSPENDED"
    );
  }

  const rememberMe = input.rememberMe !== false;
  const token = signAccessToken(user, rememberMe);
  const { refreshToken } = await issueRefreshToken(user.id, rememberMe);

  return { user, token, refreshToken, rememberMe, isNewUser };
}

async function sendResetEmail(input: {
  toEmail: string;
  fullName: string;
  resetUrl: string;
}): Promise<{ deliveryMode: "smtp" | "gmail" | "ethereal" | "direct-link"; previewUrl: string | null }> {
  const cfg = getConfig();
  const mailHtml = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; background: #0f172a; color: #e2e8f0; border-radius: 12px;">
      <h2 style="margin-top: 0; color: #f8fafc;">Reset Your Quick Round AI Password</h2>
      <p>Hi ${String(input.fullName || "there")},</p>
      <p>We received a request to reset the password for your Quick Round AI account (<strong>${input.toEmail}</strong>).</p>
      <p style="margin: 24px 0;">
        <a href="${input.resetUrl}" style="display: inline-block; padding: 12px 22px; background: #2563eb; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600;">Reset Password</a>
      </p>
      <p style="font-size: 13px; color: #94a3b8;">Or copy and paste this link into your browser:<br>${input.resetUrl}</p>
      <p style="font-size: 12px; color: #64748b;">This link expires in ${RESET_EXPIRY_MINUTES} minutes. If you didn't request this change, you can ignore this email.</p>
    </div>
  `;

  const mailText = `Hi ${input.fullName || "there"},\n\nReset your Quick Round AI password using this link (expires in ${RESET_EXPIRY_MINUTES} minutes):\n${input.resetUrl}\n`;

  const smtpUser = cfg.smtpUser || cfg.gmailUser;
  const smtpPass = cfg.smtpPass || cfg.gmailAppPassword;

  if (cfg.smtpHost && smtpUser && smtpPass) {
    const transporter = nodemailer.createTransport({
      host: cfg.smtpHost,
      port: cfg.smtpPort,
      secure: cfg.smtpSecure,
      auth: { user: smtpUser, pass: smtpPass }
    });
    await transporter.sendMail({
      from: cfg.smtpFrom || smtpUser,
      to: input.toEmail,
      subject: "Quick Round AI — Reset Your Password",
      text: mailText,
      html: mailHtml
    });
    return { deliveryMode: "smtp", previewUrl: null };
  }

  if (smtpUser && smtpPass && cfg.gmailUser) {
    const transporter = nodemailer.createTransport({
      service: "gmail",
      auth: { user: smtpUser, pass: smtpPass }
    });
    await transporter.sendMail({
      from: cfg.smtpFrom || smtpUser,
      to: input.toEmail,
      subject: "Quick Round AI — Reset Your Password",
      text: mailText,
      html: mailHtml
    });
    return { deliveryMode: "gmail", previewUrl: null };
  }

  try {
    const testAccount = await Promise.race([
      nodemailer.createTestAccount(),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Ethereal timeout")), 1500)
      )
    ]);
    const transporter = nodemailer.createTransport({
      host: testAccount.smtp.host,
      port: testAccount.smtp.port,
      secure: testAccount.smtp.secure,
      auth: { user: testAccount.user, pass: testAccount.pass }
    });
    const info = await transporter.sendMail({
      from: '"Quick Round AI Security" <no-reply@quickround.ai>',
      to: input.toEmail,
      subject: "Quick Round AI — Reset Your Password",
      text: mailText,
      html: mailHtml
    });
    return {
      deliveryMode: "ethereal",
      previewUrl: nodemailer.getTestMessageUrl(info) || null
    };
  } catch {
    return { deliveryMode: "direct-link", previewUrl: null };
  }
}

export async function requestPasswordResetService(input: {
  email: string;
  appOrigin: string;
}) {
  const cleanEmail = normalizeEmail(input.email);
  if (!isValidEmail(cleanEmail)) {
    throw new BadRequestError("Please enter a valid email address.");
  }

  const { passwordResets } = await getCollections();
  const user = await findUserByEmail(cleanEmail);

  if (!user) {
    const err = new BadRequestError(
      "No account exists with this email address in our database.",
      "EMAIL_NOT_FOUND"
    );
    Object.assign(err, { status: 404 });
    throw err;
  }

  await passwordResets.updateMany(
    { userId: user._id, used: false },
    { $set: { used: true } }
  );

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + RESET_EXPIRY_MINUTES * 60 * 1000);

  await passwordResets.insertOne({
    userId: user._id,
    email: user.email,
    tokenHash,
    used: false,
    createdAt: now,
    expiresAt
  });

  const cleanOrigin = String(input.appOrigin || "http://localhost:3000").replace(/\/+$/, "");
  const resetPath = `/auth?mode=reset&token=${rawToken}`;
  const resetUrl = `${cleanOrigin}${resetPath}`;
  const emailInfo = await sendResetEmail({
    toEmail: user.email,
    fullName: user.fullName,
    resetUrl
  });

  const exposeDirectReset =
    emailInfo.deliveryMode !== "smtp" && emailInfo.deliveryMode !== "gmail";

  return {
    ok: true,
    email: user.email,
    deliveryMode: emailInfo.deliveryMode,
    previewUrl: emailInfo.previewUrl,
    resetUrl: exposeDirectReset ? resetUrl : null,
    resetPath: exposeDirectReset ? resetPath : null,
    expiresInMinutes: RESET_EXPIRY_MINUTES
  };
}

export async function verifyResetTokenService(rawToken: unknown) {
  if (!rawToken || typeof rawToken !== "string") {
    return { valid: false, error: "Reset token is missing." };
  }
  const { passwordResets } = await getCollections();
  const doc = (await passwordResets.findOne({
    tokenHash: hashToken(rawToken.trim()),
    used: false,
    expiresAt: { $gt: new Date() }
  })) as { email?: string } | null;

  if (!doc) {
    return { valid: false, error: "This password reset link is invalid or has expired." };
  }
  return { valid: true, email: doc.email };
}

export async function resetPasswordWithTokenService(input: {
  token: string;
  password: string;
  confirmPassword: string;
}) {
  if (!input.token || typeof input.token !== "string") {
    throw new BadRequestError("Missing or invalid reset token.");
  }
  if (!isValidPassword(input.password)) {
    throw new BadRequestError("Password must be more than 6 characters (minimum 7 characters).");
  }
  if (input.password !== input.confirmPassword) {
    throw new BadRequestError("Password and Confirm Password do not match.");
  }

  const { passwordResets, refreshTokens } = await getCollections();
  const tokenHash = hashToken(input.token.trim());
  const resetDoc = (await passwordResets.findOne({
    tokenHash,
    used: false,
    expiresAt: { $gt: new Date() }
  })) as { _id: unknown; userId: unknown; email: string } | null;

  if (!resetDoc) {
    throw new BadRequestError("This password reset link is invalid or has expired.");
  }

  const passwordHash = await hashPasswordArgon2id(input.password);
  const now = new Date();
  await updateUserPassword(resetDoc.userId, passwordHash);
  await passwordResets.updateOne(
    { _id: resetDoc._id },
    { $set: { used: true, usedAt: now } }
  );
  await refreshTokens.updateMany(
    { userId: resetDoc.userId, revoked: false },
    { $set: { revoked: true, revokedAt: now } }
  );

  return { ok: true, email: resetDoc.email };
}

import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { getConfig } from "../config/env";
import { findUserRecordById } from "../db/users.repo";
import { isStrictAdminEmail, SUPER_ADMIN_EMAIL } from "../../shared/admin";
import { ForbiddenError, UnauthorizedError } from "../utils/errors";

export const ACCESS_COOKIE_NAME = "ai_bridge_token";
export const REFRESH_COOKIE_NAME = "ai_bridge_refresh";

export interface AuthenticatedUser {
  userId: string;
  email: string;
  fullName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return map;
  for (const part of cookieHeader.split(";")) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        map[key] = decodeURIComponent(val);
      } catch {
        map[key] = val;
      }
    }
  }
  return map;
}

export function extractTokenFromRequest(req: {
  headers?: { authorization?: string; cookie?: string };
  cookies?: Record<string, string>;
}): string | null {
  const authHeader = String(req.headers?.authorization || "");
  if (authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  if (req.cookies?.[ACCESS_COOKIE_NAME]) {
    return req.cookies[ACCESS_COOKIE_NAME];
  }
  const cookies = parseCookies(req.headers?.cookie);
  if (cookies[ACCESS_COOKIE_NAME]) return cookies[ACCESS_COOKIE_NAME];
  return null;
}

export function extractRefreshTokenFromRequest(req: {
  headers?: { cookie?: string };
  cookies?: Record<string, string>;
  body?: { refreshToken?: string };
}): string | null {
  if (req.body?.refreshToken && typeof req.body.refreshToken === "string") {
    return req.body.refreshToken.trim();
  }
  if (req.cookies?.[REFRESH_COOKIE_NAME]) {
    return req.cookies[REFRESH_COOKIE_NAME];
  }
  const cookies = parseCookies(req.headers?.cookie);
  return cookies[REFRESH_COOKIE_NAME] || null;
}

export function verifyAccessTokenPayload(token: string | null): AuthenticatedUser | null {
  if (!token) return null;
  try {
    const cfg = getConfig();
    const payload = jwt.verify(token, cfg.jwtSecret) as {
      sub?: string;
      email?: string;
      fullName?: string;
    };
    if (!payload?.sub || !ObjectId.isValid(payload.sub)) return null;
    return {
      userId: payload.sub,
      email: String(payload.email || ""),
      fullName: String(payload.fullName || "")
    };
  } catch {
    return null;
  }
}

function isRequestHttps(req: Request): boolean {
  const rawProto = req.headers["x-forwarded-proto"];
  const protoVal = Array.isArray(rawProto) ? rawProto[0] : rawProto;
  const firstProto = protoVal ? protoVal.split(",")[0].trim().toLowerCase() : "";
  return Boolean(req.secure || firstProto === "https");
}

export function setAuthCookies(
  res: Response,
  req: Request,
  accessToken: string,
  refreshToken: string,
  rememberMe = false
): void {
  const isHttps = isRequestHttps(req);
  const accessCookie = [
    `${ACCESS_COOKIE_NAME}=${encodeURIComponent(accessToken)}`,
    "Path=/",
    "HttpOnly",
    isHttps ? "SameSite=None" : "SameSite=Lax",
    ...(isHttps ? ["Secure"] : []),
    ...(rememberMe ? [`Max-Age=${7 * 24 * 60 * 60}`] : [])
  ].join("; ");

  const refreshCookie = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}`,
    "Path=/api/auth",
    "HttpOnly",
    isHttps ? "SameSite=None" : "SameSite=Lax",
    ...(isHttps ? ["Secure"] : []),
    `Max-Age=${7 * 24 * 60 * 60}`
  ].join("; ");

  res.setHeader("Set-Cookie", [accessCookie, refreshCookie]);
}

export function clearAuthCookies(res: Response, req: Request): void {
  const isHttps = isRequestHttps(req);
  const commonFlags = [
    "HttpOnly",
    "Max-Age=0",
    isHttps ? "SameSite=None" : "SameSite=Lax",
    ...(isHttps ? ["Secure"] : [])
  ];
  res.setHeader("Set-Cookie", [
    [`${ACCESS_COOKIE_NAME}=`, "Path=/", ...commonFlags].join("; "),
    [`${REFRESH_COOKIE_NAME}=`, "Path=/api/auth", ...commonFlags].join("; ")
  ]);
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = extractTokenFromRequest(req);
    const decoded = verifyAccessTokenPayload(token);
    if (!decoded) {
      next(new UnauthorizedError());
      return;
    }
    const dbUser = await findUserRecordById(decoded.userId);
    if (!dbUser) {
      next(new UnauthorizedError("User account not found.", "USER_NOT_FOUND"));
      return;
    }
    if (dbUser.status === "suspended" && !isStrictAdminEmail(dbUser.email)) {
      next(
        new ForbiddenError(
          "Your account has been suspended. Please contact support.",
          "ACCOUNT_SUSPENDED"
        )
      );
      return;
    }
    req.user = {
      userId: String(dbUser._id),
      email: dbUser.email,
      fullName: dbUser.fullName
    };
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAdmin(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user?.userId;
    if (!userId) {
      next(new UnauthorizedError());
      return;
    }
    const dbUser = await findUserRecordById(userId);
    if (!dbUser || !isStrictAdminEmail(dbUser.email)) {
      next(
        new ForbiddenError(
          `Admin access is strictly restricted to ${SUPER_ADMIN_EMAIL}.`,
          "ADMIN_FORBIDDEN"
        )
      );
      return;
    }
    next();
  } catch (err) {
    next(err);
  }
}

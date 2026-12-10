import type { Request, Response } from "express";
import {
  ACCESS_COOKIE_NAME,
  clearAuthCookies,
  extractRefreshTokenFromRequest,
  extractTokenFromRequest,
  setAuthCookies,
  verifyAccessTokenPayload
} from "../middleware/auth.middleware";
import { getConfig, isFirebaseConfigured } from "../config/env";
import { findUserById } from "../db/users.repo";
import { getDbStatus } from "../db/client";
import { isStrictAdminEmail } from "../shared/admin";
import {
  googleAuthService,
  loginUserService,
  registerUserService,
  requestPasswordResetService,
  resetPasswordWithTokenService,
  revokeRefreshToken,
  rotateRefreshToken,
  verifyResetTokenService
} from "../services/auth.service";

function getAppOrigin(req: Request): string {
  const cfg = getConfig();
  if (cfg.frontendUrl) {
    return cfg.frontendUrl;
  }
  const reqOrigin = typeof req.headers.origin === "string" ? req.headers.origin.trim() : "";
  if (/^https?:\/\//i.test(reqOrigin)) {
    return reqOrigin.replace(/\/+$/, "");
  }
  if (cfg.corsOrigin) {
    const firstExactOrigin = cfg.corsOrigin
      .split(",")
      .map((s) => s.trim().replace(/\/+$/, ""))
      .find((s) => /^https?:\/\//i.test(s) && !s.includes("*"));
    if (firstExactOrigin) {
      return firstExactOrigin;
    }
  }
  if (process.env.RENDER) {
    return "https://asleai-3.vercel.app";
  }
  const rawProto = req.headers["x-forwarded-proto"];
  const protoVal = Array.isArray(rawProto) ? rawProto[0] : rawProto;
  const proto =
    (protoVal ? protoVal.split(",")[0].trim() : "") || (req.secure ? "https" : "http");
  const rawHost = req.headers["x-forwarded-host"] || req.headers.host;
  const hostVal = Array.isArray(rawHost) ? rawHost[0] : rawHost;
  const host =
    (hostVal ? hostVal.split(",")[0].trim() : "") ||
    `localhost:${process.env.PORT || 3000}`;
  return `${proto}://${host}`;
}

export async function meController(req: Request, res: Response): Promise<void> {
  const token = extractTokenFromRequest(req);
  const decoded = verifyAccessTokenPayload(token);
  const hasRefreshSession = Boolean(extractRefreshTokenFromRequest(req));
  if (!decoded) {
    res.json({ authenticated: false, user: null, hasRefreshSession, db: getDbStatus() });
    return;
  }
  const user = await findUserById(decoded.userId);
  if (!user) {
    clearAuthCookies(res, req);
    res.json({ authenticated: false, user: null, hasRefreshSession: false, db: getDbStatus() });
    return;
  }
  if (user.status === "suspended" && !isStrictAdminEmail(user.email)) {
    clearAuthCookies(res, req);
    res.status(403).json({
      ok: false,
      authenticated: false,
      user: null,
      code: "ACCOUNT_SUSPENDED",
      error: "Your account has been suspended. Please contact support."
    });
    return;
  }
  res.json({ authenticated: true, user, hasRefreshSession, db: getDbStatus() });
}

export async function registerController(req: Request, res: Response): Promise<void> {
  const { fullName, email, password, rememberMe } = req.body as {
    fullName: string;
    email: string;
    password: string;
    rememberMe?: boolean;
  };
  const result = await registerUserService({ fullName, email, password, rememberMe });
  setAuthCookies(res, req, result.token, result.refreshToken, result.rememberMe);
  res.status(201).json({
    ok: true,
    user: result.user,
    token: result.token,
    rememberMe: result.rememberMe
  });
}

export async function loginController(req: Request, res: Response): Promise<void> {
  const { email, password, rememberMe } = req.body as {
    email: string;
    password: string;
    rememberMe?: boolean;
  };
  const result = await loginUserService({ email, password, rememberMe });
  setAuthCookies(res, req, result.token, result.refreshToken, result.rememberMe);
  res.json({
    ok: true,
    user: result.user,
    token: result.token,
    rememberMe: result.rememberMe
  });
}

export async function firebaseConfigController(_req: Request, res: Response): Promise<void> {
  const cfg = getConfig();
  const enabled = isFirebaseConfigured(cfg);
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    enabled,
    config: enabled ? cfg.firebase : null
  });
}

export async function googleAuthController(req: Request, res: Response): Promise<void> {
  const { idToken, rememberMe } = req.body as {
    idToken: string;
    rememberMe?: boolean;
  };
  const result = await googleAuthService({ idToken, rememberMe });
  setAuthCookies(res, req, result.token, result.refreshToken, result.rememberMe);
  res.json({
    ok: true,
    user: result.user,
    token: result.token,
    rememberMe: result.rememberMe,
    isNewUser: result.isNewUser
  });
}

export async function refreshController(req: Request, res: Response): Promise<void> {
  const rawRefresh = extractRefreshTokenFromRequest(req);
  const rotated = await rotateRefreshToken(rawRefresh || "");
  setAuthCookies(res, req, rotated.accessToken, rotated.refreshToken, rotated.rememberMe);
  res.json({
    ok: true,
    user: rotated.user,
    token: rotated.accessToken,
    rememberMe: rotated.rememberMe
  });
}

export async function logoutController(req: Request, res: Response): Promise<void> {
  const rawRefresh = extractRefreshTokenFromRequest(req);
  await revokeRefreshToken(rawRefresh);
  clearAuthCookies(res, req);
  res.json({ ok: true, cookie: ACCESS_COOKIE_NAME });
}

export async function forgotPasswordController(req: Request, res: Response): Promise<void> {
  const { email } = req.body as { email: string };
  const result = await requestPasswordResetService({
    email,
    appOrigin: getAppOrigin(req)
  });
  res.json(result);
}

export async function verifyResetTokenController(req: Request, res: Response): Promise<void> {
  const result = await verifyResetTokenService(req.query?.token);
  if (!result.valid) {
    res.status(400).json(result);
    return;
  }
  res.json(result);
}

export async function resetPasswordController(req: Request, res: Response): Promise<void> {
  const { token, password, confirmPassword } = req.body as {
    token: string;
    password: string;
    confirmPassword: string;
  };
  const result = await resetPasswordWithTokenService({ token, password, confirmPassword });
  res.json(result);
}

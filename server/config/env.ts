import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import "dotenv/config";
import {
  resolveRazorpayCredentialsFromSources,
  type ResolvedRazorpayCredentials
} from "../services/razorpay.helpers";
import { shouldRunHeadlessBridge } from "../shared/bridge-warmup";

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface RazorpayConfig {
  keyId: string;
  keySecret: string;
}

export interface AppConfig {
  nodeEnv: "development" | "production" | "test";
  port: number;
  mongodbUri: string;
  mongodbDbName: string;
  jwtSecret: string;
  jwtRefreshSecret: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  gmailUser: string;
  gmailAppPassword: string;
  aiBridgeBrowser: string;
  aiBridgeCdpUrl: string;
  aiBridgeProfileMode: string;
  aiBridgeHeadless: boolean;
  corsOrigin: string;
  frontendUrl: string;
  firebase: FirebaseClientConfig;
  razorpay: RazorpayConfig;
}

let cachedConfig: AppConfig | null = null;

function readDotenvOverrides(): Record<string, string> {
  const merged: Record<string, string> = {};
  const searchDirs = [path.resolve(process.cwd(), ".."), process.cwd()];
  for (const dir of searchDirs) {
    for (const filename of [".env", ".env.local"]) {
      try {
        const envPath = path.join(dir, filename);
        if (fs.existsSync(envPath)) {
          Object.assign(merged, dotenv.parse(fs.readFileSync(envPath, "utf8")));
        }
      } catch {
        // Ignore unreadable env file
      }
    }
  }
  return merged;
}

export function getRazorpayCredentialsWithMeta(): ResolvedRazorpayCredentials {
  return resolveRazorpayCredentialsFromSources({
    nodeEnv: process.env.NODE_ENV,
    fileEnv: readDotenvOverrides(),
    processEnv: process.env
  });
}

export function getRazorpayCredentials(): RazorpayConfig {
  const { keyId, keySecret } = getRazorpayCredentialsWithMeta();
  return { keyId, keySecret };
}

export function getAiBridgeHeadless(): boolean {
  const nodeEnv = process.env.NODE_ENV;
  if (nodeEnv === "production" || nodeEnv === "test") {
    return shouldRunHeadlessBridge(process.env);
  }
  const overrides = readDotenvOverrides();
  const mergedEnv: Record<string, string | undefined> = {
    ...process.env,
    ...(overrides.AI_BRIDGE_HEADLESS !== undefined
      ? { AI_BRIDGE_HEADLESS: overrides.AI_BRIDGE_HEADLESS }
      : {})
  };
  return shouldRunHeadlessBridge(mergedEnv);
}

export function resolveServerPort(
  nodeEnv: AppConfig["nodeEnv"],
  env: Record<string, string | undefined> = process.env
): number {
  const envPort =
    nodeEnv === "production"
      ? env.PORT
      : env.PORT !== "8080"
        ? env.PORT
        : undefined;
  const rawPort = Number(env.APP_PORT || envPort || 3000);
  return Number.isFinite(rawPort) && rawPort > 0 ? rawPort : 3000;
}

export function getConfig(): AppConfig {
  if (cachedConfig) return cachedConfig;

  const rawEnv = process.env.NODE_ENV;
  const nodeEnv: AppConfig["nodeEnv"] =
    rawEnv === "production" ? "production" : rawEnv === "test" ? "test" : "development";

  const jwtSecret =
    process.env.JWT_SECRET?.trim() || "ai-bridge-dev-secret-key-2026";
  const jwtRefreshSecret =
    process.env.JWT_REFRESH_SECRET?.trim() || `${jwtSecret}:refresh`;

  const port = resolveServerPort(nodeEnv, process.env);

  cachedConfig = {
    nodeEnv,
    port,
    mongodbUri: process.env.MONGODB_URI?.trim() || "",
    mongodbDbName: process.env.MONGODB_DB_NAME?.trim() || "ai_bridge",
    jwtSecret,
    jwtRefreshSecret,
    smtpHost: process.env.SMTP_HOST?.trim() || "",
    smtpPort: Number(process.env.SMTP_PORT) || 587,
    smtpSecure: process.env.SMTP_SECURE === "true",
    smtpUser: process.env.SMTP_USER?.trim() || "",
    smtpPass: process.env.SMTP_PASS?.trim() || "",
    smtpFrom: process.env.SMTP_FROM?.trim() || "",
    gmailUser: process.env.GMAIL_USER?.trim() || "",
    gmailAppPassword: process.env.GMAIL_APP_PASSWORD?.trim() || "",
    aiBridgeBrowser: process.env.AI_BRIDGE_BROWSER?.trim().toLowerCase() || "",
    aiBridgeCdpUrl: process.env.AI_BRIDGE_CDP_URL?.trim() || "",
    aiBridgeProfileMode: (process.env.AI_BRIDGE_PROFILE_MODE || "persistent").trim().toLowerCase(),
    aiBridgeHeadless: getAiBridgeHeadless(),
    corsOrigin: process.env.CORS_ORIGIN?.trim() || "",
    frontendUrl: process.env.FRONTEND_URL?.trim().replace(/\/+$/, "") || "",
    firebase: {
      apiKey: (
        process.env.FIREBASE_API_KEY ||
        process.env.NEXT_PUBLIC_FIREBASE_API_KEY ||
        ""
      ).trim(),
      authDomain: (
        process.env.FIREBASE_AUTH_DOMAIN ||
        process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ||
        ""
      ).trim(),
      projectId: (
        process.env.FIREBASE_PROJECT_ID ||
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ||
        ""
      ).trim(),
      storageBucket: (
        process.env.FIREBASE_STORAGE_BUCKET ||
        process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET ||
        ""
      ).trim(),
      messagingSenderId: (
        process.env.FIREBASE_MESSAGING_SENDER_ID ||
        process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ||
        ""
      ).trim(),
      appId: (
        process.env.FIREBASE_APP_ID ||
        process.env.NEXT_PUBLIC_FIREBASE_APP_ID ||
        ""
      ).trim()
    },
    razorpay: getRazorpayCredentials()
  };

  return cachedConfig;
}

export function isFirebaseConfigured(cfg: AppConfig = getConfig()): boolean {
  const fb = cfg.firebase;
  return Boolean(fb.apiKey && fb.authDomain && fb.projectId && fb.appId);
}

export function isRazorpayConfigured(creds: RazorpayConfig = getRazorpayCredentials()): boolean {
  return Boolean(creds.keyId && creds.keySecret);
}


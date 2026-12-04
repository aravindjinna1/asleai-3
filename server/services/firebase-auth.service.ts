import jwt, { type JwtHeader, type JwtPayload } from "jsonwebtoken";
import { getConfig } from "../config/env";
import { AppError, UnauthorizedError } from "../utils/errors";

const GOOGLE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

const MIN_CERT_TTL_MS = 60_000;
const MAX_CERT_TTL_MS = 6 * 60 * 60 * 1000;
const FORCE_REFRESH_COOLDOWN_MS = 10_000;

export type CertMap = Record<string, string>;

export interface VerifiedFirebaseGoogleUser {
  uid: string;
  email: string;
  emailVerified: true;
  fullName: string;
  avatarUrl?: string;
}

export interface VerifyFirebaseTokenOptions {
  projectId?: string;
  nowSeconds?: number;
  getCerts?: (forceRefresh?: boolean) => Promise<CertMap>;
}

interface FirebaseJwtClaims extends JwtPayload {
  auth_time?: unknown;
  email?: unknown;
  email_verified?: unknown;
  name?: unknown;
  picture?: unknown;
  firebase?: {
    sign_in_provider?: unknown;
    identities?: Record<string, unknown>;
  };
}

let cachedCerts: CertMap | null = null;
let cachedCertsExpiresAt = 0;
let lastCertFetchAt = 0;
let certFetchInFlight: Promise<CertMap> | null = null;

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age\s*=\s*(\d+)/i);
  if (!match) return 300;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 300;
}

export async function fetchGoogleSecureTokenCerts(forceRefresh = false): Promise<CertMap> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  if (forceRefresh && cachedCerts && now - lastCertFetchAt < FORCE_REFRESH_COOLDOWN_MS) {
    return cachedCerts;
  }
  if (certFetchInFlight) {
    return certFetchInFlight;
  }

  certFetchInFlight = (async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(GOOGLE_CERTS_URL, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
      if (!response.ok) {
        throw new Error(`Google certificate endpoint returned HTTP ${response.status}`);
      }
      const data = (await response.json()) as Record<string, unknown>;
      const cleaned: CertMap = {};
      for (const [kid, pem] of Object.entries(data || {})) {
        if (typeof pem === "string" && pem.includes("BEGIN CERTIFICATE")) {
          cleaned[kid] = pem;
        }
      }
      if (Object.keys(cleaned).length === 0) {
        throw new Error("Google certificate response contained no valid x509 certificates");
      }
      const maxAgeMs = Math.min(
        MAX_CERT_TTL_MS,
        Math.max(MIN_CERT_TTL_MS, parseMaxAgeSeconds(response.headers.get("cache-control")) * 1000)
      );
      cachedCerts = cleaned;
      lastCertFetchAt = Date.now();
      cachedCertsExpiresAt = lastCertFetchAt + maxAgeMs;
      return cleaned;
    } catch (err) {
      if (cachedCerts) {
        return cachedCerts;
      }
      throw new AppError(
        `Unable to verify Google authentication certificates right now: ${
          err instanceof Error ? err.message : String(err)
        }`,
        503,
        "FIREBASE_CERTS_UNAVAILABLE"
      );
    } finally {
      clearTimeout(timeout);
      certFetchInFlight = null;
    }
  })();

  return certFetchInFlight;
}

export function resetFirebaseCertCacheForTests(): void {
  cachedCerts = null;
  cachedCertsExpiresAt = 0;
  lastCertFetchAt = 0;
  certFetchInFlight = null;
}

function deriveDisplayName(rawName: unknown, email: string): string {
  if (typeof rawName === "string" && rawName.trim().length >= 2) {
    return rawName.trim().slice(0, 100);
  }
  const localPart = email.split("@")[0] || "Google User";
  const cleaned = localPart.replace(/[._-]+/g, " ").trim();
  return (cleaned.length >= 2 ? cleaned : "Google User").slice(0, 100);
}

export async function verifyFirebaseIdToken(
  idToken: string,
  options: VerifyFirebaseTokenOptions = {}
): Promise<VerifiedFirebaseGoogleUser> {
  const projectId = (options.projectId ?? getConfig().firebase.projectId).trim();
  if (!projectId) {
    throw new AppError(
      "Google Sign-In via Firebase is not configured on the server.",
      503,
      "FIREBASE_NOT_CONFIGURED"
    );
  }

  const trimmedToken = String(idToken || "").trim();
  if (!trimmedToken || trimmedToken.split(".").length !== 3) {
    throw new UnauthorizedError("Invalid Google authentication token format.", "INVALID_FIREBASE_TOKEN");
  }

  const decodedComplete = jwt.decode(trimmedToken, { complete: true }) as {
    header?: Partial<JwtHeader>;
  } | null;

  const header = decodedComplete?.header;
  if (!header || header.alg !== "RS256" || typeof header.kid !== "string" || !header.kid.trim()) {
    throw new UnauthorizedError("Invalid Google token header.", "INVALID_FIREBASE_TOKEN");
  }

  const getCerts = options.getCerts ?? fetchGoogleSecureTokenCerts;
  let certs = await getCerts(false);
  let signingKey = certs[header.kid];

  if (!signingKey) {
    certs = await getCerts(true);
    signingKey = certs[header.kid];
  }

  if (!signingKey) {
    throw new UnauthorizedError(
      "Google token signing key is unknown or expired. Please try signing in again.",
      "INVALID_FIREBASE_KEY"
    );
  }

  const nowSeconds = options.nowSeconds ?? Math.floor(Date.now() / 1000);

  let payload: FirebaseJwtClaims;
  try {
    payload = jwt.verify(trimmedToken, signingKey, {
      algorithms: ["RS256"],
      audience: projectId,
      issuer: `https://securetoken.google.com/${projectId}`,
      clockTolerance: 30,
      clockTimestamp: nowSeconds
    }) as FirebaseJwtClaims;
  } catch (err) {
    throw new UnauthorizedError(
      err instanceof jwt.TokenExpiredError
        ? "Google sign-in session expired. Please try again."
        : "Invalid Google authentication token.",
      "INVALID_FIREBASE_TOKEN"
    );
  }

  const uid = typeof payload.sub === "string" ? payload.sub.trim() : "";
  if (!uid || uid.length > 128) {
    throw new UnauthorizedError("Google token is missing a valid user subject.", "INVALID_FIREBASE_SUB");
  }

  if (typeof payload.iat !== "number" || payload.iat > nowSeconds + 60) {
    throw new UnauthorizedError("Google token issued-at time is invalid.", "INVALID_FIREBASE_IAT");
  }

  if (typeof payload.auth_time === "number" && payload.auth_time > nowSeconds + 60) {
    throw new UnauthorizedError("Google token authentication time is invalid.", "INVALID_FIREBASE_AUTH_TIME");
  }

  const signInProvider = payload.firebase?.sign_in_provider;
  if (typeof signInProvider === "string" && signInProvider && signInProvider !== "google.com") {
    throw new UnauthorizedError(
      "Only Google Sign-In tokens are accepted for this endpoint.",
      "INVALID_FIREBASE_PROVIDER"
    );
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new UnauthorizedError("Google account did not return a valid email address.", "MISSING_EMAIL");
  }

  if (payload.email_verified !== true) {
    throw new UnauthorizedError(
      "Your Google email address must be verified before signing in.",
      "EMAIL_NOT_VERIFIED"
    );
  }

  const avatarUrl =
    typeof payload.picture === "string" && /^https:\/\//i.test(payload.picture.trim())
      ? payload.picture.trim().slice(0, 500)
      : undefined;

  return {
    uid,
    email,
    emailVerified: true,
    fullName: deriveDisplayName(payload.name, email),
    ...(avatarUrl ? { avatarUrl } : {})
  };
}

import crypto from "crypto";

export const MIN_RAZORPAY_AMOUNT_PAISE = 100;

export function computeRazorpaySignature(
  orderId: string,
  paymentId: string,
  keySecret: string
): string {
  return crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

export function verifyRazorpaySignature(input: {
  orderId: string;
  paymentId: string;
  signature: string;
  keySecret: string;
}): boolean {
  const orderId = String(input.orderId || "").trim();
  const paymentId = String(input.paymentId || "").trim();
  const signature = String(input.signature || "").trim().toLowerCase();
  const keySecret = String(input.keySecret || "");

  if (!orderId || !paymentId || !signature || !keySecret) {
    return false;
  }

  const expectedHex = computeRazorpaySignature(orderId, paymentId, keySecret);
  if (!/^[a-f0-9]+$/i.test(signature)) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const receivedBuf = Buffer.from(signature, "utf8");
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export function validateOrderAmountPaise(
  rawAmount: unknown
): { valid: true; amountPaise: number } | { valid: false; error: string } {
  if (typeof rawAmount !== "number" || !Number.isFinite(rawAmount) || !Number.isInteger(rawAmount)) {
    return { valid: false, error: "Order amount must be a valid integer in paise." };
  }
  if (rawAmount < MIN_RAZORPAY_AMOUNT_PAISE) {
    return {
      valid: false,
      error: `Minimum Razorpay order amount is ${MIN_RAZORPAY_AMOUNT_PAISE} paise (₹1.00).`
    };
  }
  return { valid: true, amountPaise: rawAmount };
}

export function buildSafeReceipt(rawReceipt?: string): string {
  const cleaned = String(rawReceipt || "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "");
  if (cleaned) {
    return cleaned.slice(0, 40);
  }
  return `qr_${Date.now().toString(36)}_${crypto.randomBytes(3).toString("hex")}`.slice(0, 40);
}

export function classifyRazorpayApiError(err: unknown): {
  statusCode: 401 | 500;
  code: string;
  message: string;
} {
  const anyErr = err as {
    statusCode?: number;
    response?: { status?: number };
    error?: { code?: string; description?: string; reason?: string };
    message?: string;
  };

  const upstreamStatus = Number(anyErr?.statusCode ?? anyErr?.response?.status ?? 0);
  const errorDesc = String(anyErr?.error?.description || anyErr?.message || "").trim();
  const errorCode = String(anyErr?.error?.code || "").trim();

  if (
    upstreamStatus === 401 ||
    /authentication failed|invalid api key|unauthorized/i.test(errorDesc)
  ) {
    return {
      statusCode: 401,
      code: "RAZORPAY_AUTH_FAILED",
      message: "Razorpay authentication failed. Please check your configured Key ID and Key Secret."
    };
  }

  return {
    statusCode: 500,
    code: errorCode || "RAZORPAY_ORDER_FAILED",
    message: errorDesc || "Unable to create Razorpay order right now. Please try again."
  };
}

export function maskRazorpayKeyId(keyId?: string | null): string {
  const clean = String(keyId || "").trim();
  if (!clean) return "(empty)";
  if (clean.length <= 12) return `${clean.slice(0, 4)}***`;
  return `${clean.slice(0, 10)}...${clean.slice(-4)}`;
}

function cleanEnvValue(raw: unknown): string {
  const trimmed = typeof raw === "string" ? raw.trim() : "";
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export interface ResolvedRazorpayCredentials {
  keyId: string;
  keySecret: string;
  source: "file" | "process_env" | "mixed" | "none";
}

export function resolveRazorpayCredentialsFromSources(input: {
  nodeEnv?: string;
  fileEnv?: Record<string, string | undefined>;
  processEnv?: Record<string, string | undefined>;
}): ResolvedRazorpayCredentials {
  const fileEnv = input.fileEnv || {};
  const processEnv = input.processEnv || {};
  const isProd = String(input.nodeEnv || "").trim() === "production";

  const fileKeyId =
    cleanEnvValue(fileEnv.RAZORPAY_KEY_ID) || cleanEnvValue(fileEnv.NEXT_PUBLIC_RAZORPAY_KEY_ID);
  const fileKeySecret = cleanEnvValue(fileEnv.RAZORPAY_KEY_SECRET);

  const procKeyId =
    cleanEnvValue(processEnv.RAZORPAY_KEY_ID) || cleanEnvValue(processEnv.NEXT_PUBLIC_RAZORPAY_KEY_ID);
  const procKeySecret = cleanEnvValue(processEnv.RAZORPAY_KEY_SECRET);

  const hasFilePair = Boolean(fileKeyId && fileKeySecret);
  const hasProcPair = Boolean(procKeyId && procKeySecret);

  if (isProd) {
    if (hasProcPair) {
      return { keyId: procKeyId, keySecret: procKeySecret, source: "process_env" };
    }
    if (hasFilePair) {
      return { keyId: fileKeyId, keySecret: fileKeySecret, source: "file" };
    }
  } else {
    if (hasFilePair) {
      return { keyId: fileKeyId, keySecret: fileKeySecret, source: "file" };
    }
    if (hasProcPair) {
      return { keyId: procKeyId, keySecret: procKeySecret, source: "process_env" };
    }
  }

  const keyId = isProd ? procKeyId || fileKeyId : fileKeyId || procKeyId;
  const keySecret = isProd ? procKeySecret || fileKeySecret : fileKeySecret || procKeySecret;

  if (!keyId && !keySecret) {
    return { keyId: "", keySecret: "", source: "none" };
  }

  return { keyId, keySecret, source: "mixed" };
}


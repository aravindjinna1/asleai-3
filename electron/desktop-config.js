const fs = require("fs");
const path = require("path");

const LOCAL_DEV_PORT_DEFAULT = 3000;
const DEFAULT_UPDATE_CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;
const DEFAULT_FRONTEND_CHECK_INTERVAL_MS = 5 * 60 * 1000;

const TRUSTED_EXTERNAL_AUTH_AND_PAYMENT_HOSTS = new Set([
  "accounts.google.com",
  "apis.google.com",
  "checkout.razorpay.com",
  "api.razorpay.com"
]);

function readBundledDesktopConfig(configPath = path.join(__dirname, "desktop-config.json")) {
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function normalizeHttpsOriginUrl(rawUrl) {
  const input = String(rawUrl || "").trim();
  if (!input) return null;
  try {
    const parsed = new URL(input);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

function normalizeHttpsTargetUrl(rawUrl) {
  const input = String(rawUrl || "").trim();
  if (!input) return null;
  try {
    const parsed = new URL(input);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    // Strip trailing slash from root path for clean origin+route joining
    return parsed.pathname === "/" && !parsed.search && !parsed.hash
      ? parsed.origin
      : parsed.toString();
  } catch {
    return null;
  }
}

function resolveDesktopRuntimeConfig({
  isPackaged = false,
  env = process.env,
  configPath = path.join(__dirname, "desktop-config.json")
} = {}) {
  const bundled = readBundledDesktopConfig(configPath);
  const configuredPort = Number(
    env.APP_PORT || (env.PORT !== "8080" ? env.PORT : LOCAL_DEV_PORT_DEFAULT)
  );
  const serverPort =
    Number.isInteger(configuredPort) && configuredPort > 0
      ? configuredPort
      : LOCAL_DEV_PORT_DEFAULT;

  const localDevOrigin = `http://localhost:${serverPort}`;
  const forceRemoteInDev = !isPackaged && String(env.QR_LOAD_REMOTE || "").trim() === "1";
  const useRemoteFrontend = Boolean(isPackaged || forceRemoteInDev);

  // Packaged builds strictly honor bundled trusted configuration to prevent env-hijacking.
  const rawRemoteUrl =
    !isPackaged && env.QR_REMOTE_URL
      ? String(env.QR_REMOTE_URL)
      : String(bundled.remoteFrontendUrl || "");
  const remoteFrontendUrl = normalizeHttpsTargetUrl(rawRemoteUrl);
  const remoteOrigin = normalizeHttpsOriginUrl(remoteFrontendUrl);

  const allowedOrigins = new Set();
  if (remoteOrigin) {
    allowedOrigins.add(remoteOrigin);
  }
  if (Array.isArray(bundled.allowedOrigins)) {
    for (const candidate of bundled.allowedOrigins) {
      const origin = normalizeHttpsOriginUrl(candidate);
      if (origin) allowedOrigins.add(origin);
    }
  }
  if (!useRemoteFrontend) {
    allowedOrigins.add(localDevOrigin);
    allowedOrigins.add(`http://127.0.0.1:${serverPort}`);
  }

  const updateCheckIntervalMs = Math.max(
    60 * 1000,
    Number(bundled.updateCheckIntervalMs || DEFAULT_UPDATE_CHECK_INTERVAL_MS)
  );
  const frontendCheckIntervalMs = Math.max(
    30 * 1000,
    Number(bundled.frontendCheckIntervalMs || DEFAULT_FRONTEND_CHECK_INTERVAL_MS)
  );

  return {
    appName: String(bundled.appName || "Quick Round AI"),
    appId: String(bundled.appId || "com.quickroundai.desktop"),
    isPackaged: Boolean(isPackaged),
    useRemoteFrontend,
    serverPort,
    localDevOrigin,
    remoteFrontendUrl,
    remoteOrigin,
    startUrl: useRemoteFrontend ? remoteFrontendUrl : localDevOrigin,
    allowedOrigins: Array.from(allowedOrigins),
    githubOwner: String(bundled.githubOwner || "").trim(),
    githubRepo: String(bundled.githubRepo || "").trim(),
    updateChannel: String(bundled.updateChannel || "latest").trim() || "latest",
    updateCheckIntervalMs,
    frontendCheckIntervalMs
  };
}

function isTrustedAppUrl(rawUrl, runtimeConfig) {
  const input = String(rawUrl || "").trim();
  if (!input) return false;
  if (input.startsWith("file://")) {
    // Only allow internal bundled loading/offline screens in mainWin
    const normalized = input.replace(/\\/g, "/");
    return (
      normalized.endsWith("/electron/assets/loading.html") ||
      normalized.endsWith("/electron/assets/offline.html") ||
      normalized.endsWith("/electron/assets/restore-floater.html")
    );
  }
  try {
    const parsed = new URL(input);
    if (runtimeConfig.useRemoteFrontend && parsed.protocol !== "https:") {
      return false;
    }
    if (!runtimeConfig.useRemoteFrontend && parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return runtimeConfig.allowedOrigins.includes(parsed.origin);
  } catch {
    return false;
  }
}

function isTrustedAuthOrPaymentPopupUrl(rawUrl) {
  const input = String(rawUrl || "").trim();
  if (!input) return false;
  try {
    const parsed = new URL(input);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (TRUSTED_EXTERNAL_AUTH_AND_PAYMENT_HOSTS.has(host)) return true;
    if (host.endsWith(".firebaseapp.com") || host.endsWith(".web.app")) return true;
    return false;
  } catch {
    return false;
  }
}

function buildDesktopContentSecurityPolicy(runtimeConfig) {
  const appOrigins = runtimeConfig.allowedOrigins.length
    ? runtimeConfig.allowedOrigins.join(" ")
    : "'self'";
  const wsOrigins = runtimeConfig.allowedOrigins
    .map((origin) => origin.replace(/^https:/, "wss:").replace(/^http:/, "ws:"))
    .join(" ");

  const directives = [
    `default-src 'self' ${appOrigins}`,
    `script-src 'self' 'unsafe-inline' ${appOrigins} https://checkout.razorpay.com https://apis.google.com https://www.gstatic.com`,
    `style-src 'self' 'unsafe-inline' ${appOrigins} https://fonts.googleapis.com`,
    `img-src 'self' data: blob: https: ${appOrigins}`,
    `font-src 'self' data: https://fonts.gstatic.com ${appOrigins}`,
    `connect-src 'self' ${appOrigins} ${wsOrigins} https://apis.google.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.googleapis.com https://*.firebaseapp.com https://*.web.app https://api.razorpay.com https://lumberjack.razorpay.com https://checkout.razorpay.com`,
    `frame-src 'self' ${appOrigins} https://accounts.google.com https://*.firebaseapp.com https://*.web.app https://api.razorpay.com https://checkout.razorpay.com`,
    `media-src 'self' blob: mediastream: ${appOrigins}`,
    `worker-src 'self' blob: ${appOrigins}`,
    `object-src 'none'`,
    `base-uri 'self'`
  ];
  return directives.join("; ");
}

module.exports = {
  readBundledDesktopConfig,
  normalizeHttpsOriginUrl,
  normalizeHttpsTargetUrl,
  resolveDesktopRuntimeConfig,
  isTrustedAppUrl,
  isTrustedAuthOrPaymentPopupUrl,
  buildDesktopContentSecurityPolicy
};

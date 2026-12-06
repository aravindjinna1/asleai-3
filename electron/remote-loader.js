const { isWorkspaceRoute } = require("./electron-opacity-policy");

const DEFAULT_ACTIVITY_STATE = {
  streaming: false,
  listening: false,
  readingScreen: false,
  busyAiOpsCount: 0,
  interviewActive: false,
  hasDraft: false,
  modalOpen: false,
  route: "/"
};

function normalizeActivityState(raw = {}) {
  return {
    streaming: Boolean(raw.streaming),
    listening: Boolean(raw.listening),
    readingScreen: Boolean(raw.readingScreen),
    busyAiOpsCount: Math.max(0, Number(raw.busyAiOpsCount || 0) || 0),
    interviewActive: Boolean(raw.interviewActive),
    hasDraft: Boolean(raw.hasDraft),
    modalOpen: Boolean(raw.modalOpen),
    route: String(raw.route || "/")
  };
}

function isUserSessionBusy(activityState = DEFAULT_ACTIVITY_STATE) {
  const s = normalizeActivityState(activityState);
  return (
    s.streaming ||
    s.listening ||
    s.readingScreen ||
    s.busyAiOpsCount > 0 ||
    s.interviewActive ||
    s.hasDraft ||
    s.modalOpen
  );
}

function isSafeToRefreshFrontend(activityState = DEFAULT_ACTIVITY_STATE, currentUrl = "") {
  if (isUserSessionBusy(activityState)) return false;
  // Never auto-reload mid-workspace unless explicitly idle AND no timer/draft/listening active;
  // additionally require non-workspace route OR verified completely idle state.
  const route = activityState?.route || currentUrl || "/";
  if (isWorkspaceRoute(route) && activityState?.interviewActive) {
    return false;
  }
  return true;
}

function extractFrontendFingerprint(payloadOrHeaders) {
  if (!payloadOrHeaders) return null;
  if (typeof payloadOrHeaders === "object" && payloadOrHeaders.fingerprint) {
    return String(payloadOrHeaders.fingerprint).trim() || null;
  }
  if (typeof payloadOrHeaders === "object" && payloadOrHeaders.buildId) {
    return String(payloadOrHeaders.buildId).trim() || null;
  }
  if (typeof payloadOrHeaders === "string") {
    const trimmed = payloadOrHeaders.trim();
    return trimmed || null;
  }
  return null;
}

function shouldTriggerFrontendRefresh({
  baselineFingerprint,
  latestFingerprint,
  activityState,
  currentUrl
}) {
  if (!baselineFingerprint || !latestFingerprint) {
    return { updateDetected: false, shouldReloadNow: false };
  }
  if (baselineFingerprint === latestFingerprint) {
    return { updateDetected: false, shouldReloadNow: false };
  }
  return {
    updateDetected: true,
    shouldReloadNow: isSafeToRefreshFrontend(activityState, currentUrl)
  };
}

function isHttpServerFailureStatus(statusCode) {
  return Number.isFinite(Number(statusCode)) && Number(statusCode) >= 500;
}

module.exports = {
  DEFAULT_ACTIVITY_STATE,
  normalizeActivityState,
  isUserSessionBusy,
  isSafeToRefreshFrontend,
  extractFrontendFingerprint,
  shouldTriggerFrontendRefresh,
  isHttpServerFailureStatus
};

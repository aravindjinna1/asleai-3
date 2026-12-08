function isHealthStatusAcceptable(statusCode) {
  const code = Number(statusCode);
  return Number.isFinite(code) && ((code >= 200 && code < 500) || code === 503);
}

function isManagedByDevRunner(env = process.env) {
  return String(env?.QR_DEV_RUNNER || "").trim() === "1";
}

async function probeServerWithRetries(checkOnce, options = {}) {
  const attempts = Math.max(1, Number(options.attempts) || 1);
  const delayMs = Math.max(0, Number(options.delayMs) || 0);
  const waitFn =
    typeof options.sleep === "function"
      ? options.sleep
      : (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      if (await checkOnce()) {
        return true;
      }
    } catch {
      // Retry on transient health probe errors
    }
    if (attempt + 1 < attempts && delayMs > 0) {
      await waitFn(delayMs);
    }
  }
  return false;
}

module.exports = {
  isHealthStatusAcceptable,
  isManagedByDevRunner,
  probeServerWithRetries
};

const fs = require("fs");
const path = require("path");
const { normalizeHttpsOriginUrl, normalizeHttpsTargetUrl } = require("../electron/desktop-config");

const ROOT_DIR = path.resolve(__dirname, "..");
const DESKTOP_CONFIG_PATH = path.join(ROOT_DIR, "electron", "desktop-config.json");
const PACKAGE_JSON_PATH = path.join(ROOT_DIR, "package.json");

function main() {
  const config = JSON.parse(fs.readFileSync(DESKTOP_CONFIG_PATH, "utf8"));
  const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, "utf8"));

  const envRemote =
    process.env.DESKTOP_REMOTE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_REMOTE_URL ||
    "";

  if (envRemote.trim()) {
    const validTarget = normalizeHttpsTargetUrl(envRemote);
    const validOrigin = normalizeHttpsOriginUrl(validTarget);
    if (!validTarget || !validOrigin) {
      throw new Error(`Invalid DESKTOP_REMOTE_URL "${envRemote}". Must be a valid HTTPS URL.`);
    }
    config.remoteFrontendUrl = validTarget;
    const extraOrigins = String(process.env.DESKTOP_ALLOWED_ORIGINS || "")
      .split(",")
      .map((s) => normalizeHttpsOriginUrl(s))
      .filter(Boolean);
    config.allowedOrigins = Array.from(new Set([validOrigin, ...extraOrigins]));
  } else {
    const existingTarget = normalizeHttpsTargetUrl(config.remoteFrontendUrl);
    if (!existingTarget) {
      throw new Error(
        "electron/desktop-config.json remoteFrontendUrl must be a valid HTTPS URL (or set DESKTOP_REMOTE_URL)."
      );
    }
  }

  const githubRepoSlug = String(process.env.GITHUB_REPOSITORY || "").trim();
  const [slugOwner, slugRepo] = githubRepoSlug.includes("/")
    ? githubRepoSlug.split("/", 2)
    : ["", ""];
  const ghOwner = (process.env.GH_OWNER || slugOwner || config.githubOwner || "").trim();
  const ghRepo = (process.env.GH_REPO || slugRepo || config.githubRepo || "").trim();

  if (ghOwner && ghRepo) {
    config.githubOwner = ghOwner;
    config.githubRepo = ghRepo;
    if (pkg.build && Array.isArray(pkg.build.publish) && pkg.build.publish[0]) {
      pkg.build.publish[0].owner = ghOwner;
      pkg.build.publish[0].repo = ghRepo;
    }
  }

  const tagVersion = String(process.env.RELEASE_VERSION || process.env.GITHUB_REF_NAME || "")
    .trim()
    .replace(/^v/i, "");
  if (tagVersion && /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(tagVersion)) {
    pkg.version = tagVersion;
  }

  fs.writeFileSync(DESKTOP_CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  fs.writeFileSync(PACKAGE_JSON_PATH, `${JSON.stringify(pkg, null, 2)}\n`, "utf8");

  console.log(
    `Desktop build configured: version=${pkg.version}, remoteFrontendUrl=${config.remoteFrontendUrl}, github=${config.githubOwner}/${config.githubRepo}`
  );
}

main();

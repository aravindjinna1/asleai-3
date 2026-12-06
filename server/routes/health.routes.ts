import fs from "fs";
import path from "path";
import { Router } from "express";
import { publicLatestDesktopReleaseController } from "../controllers/admin.controller";
import { getHealthStatus } from "../services/health.service";
import { asyncHandler } from "../utils/errors";

export const healthRouter = Router();

let cachedPackageVersion = "1.0.0";
try {
  const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf8")) as {
    version?: string;
  };
  if (pkg.version) cachedPackageVersion = pkg.version;
} catch {
  // Keep fallback version
}

function getBuildFingerprint(): { buildId: string; version: string; fingerprint: string } {
  let buildId =
    process.env.VERCEL_DEPLOYMENT_ID ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.NEXT_BUILD_ID ||
    "";
  if (!buildId) {
    try {
      const buildIdPath = path.join(process.cwd(), ".next", "BUILD_ID");
      if (fs.existsSync(buildIdPath)) {
        buildId = fs.readFileSync(buildIdPath, "utf8").trim();
      }
    } catch {
      // Ignore in dev mode
    }
  }
  const resolvedBuild = buildId || `v-${cachedPackageVersion}`;
  return {
    buildId: resolvedBuild,
    version: cachedPackageVersion,
    fingerprint: `${cachedPackageVersion}:${resolvedBuild}`
  };
}

healthRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    const report = await getHealthStatus();
    res.status(report.ok ? 200 : 503).json(report);
  })
);

healthRouter.get(
  "/ready",
  asyncHandler(async (_req, res) => {
    const report = await getHealthStatus();
    res.status(report.ok ? 200 : 503).json({ ready: report.ok, db: report.db });
  })
);

healthRouter.get("/frontend-version", (_req, res) => {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.json({ ok: true, ...getBuildFingerprint() });
});

healthRouter.get("/desktop/latest", asyncHandler(publicLatestDesktopReleaseController));

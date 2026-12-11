import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_ALLOWED_CORS_ORIGINS,
  isAllowedCorsOrigin,
  parseAllowedCorsOrigins
} from "../server/middleware/security.middleware";
import {
  PRODUCTION_BACKEND_URL,
  apiUrl,
  normalizeBackendBaseUrl,
  resolveBackendBaseUrl,
  wsUrl
} from "../client/lib/backend-url";

const ROOT_DIR = path.resolve(__dirname, "..");

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".next" || entry.name === "dist") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("standalone Vercel client & Render server architecture", () => {
  it("keeps client/shared and server/shared byte-identical", () => {
    const clientShared = path.join(ROOT_DIR, "client", "shared");
    const serverShared = path.join(ROOT_DIR, "server", "shared");

    const clientFiles = fs.readdirSync(clientShared).sort();
    const serverFiles = fs.readdirSync(serverShared).sort();
    expect(serverFiles).toEqual(clientFiles);

    for (const file of clientFiles) {
      const a = fs.readFileSync(path.join(clientShared, file), "utf8");
      const b = fs.readFileSync(path.join(serverShared, file), "utf8");
      expect(b).toBe(a);
    }
  });

  it("ensures client/ has zero imports outside /client and server/ has zero imports outside /server", () => {
    const clientRoot = path.join(ROOT_DIR, "client");
    for (const file of collectSourceFiles(clientRoot)) {
      const content = fs.readFileSync(file, "utf8");
      const matches = content.matchAll(/from\s+["'](\.[^"']+)["']/g);
      for (const m of matches) {
        const resolved = path.resolve(path.dirname(file), m[1]);
        expect(
          resolved.startsWith(clientRoot + path.sep) || resolved === clientRoot,
          `${path.relative(ROOT_DIR, file)} escapes /client via ${m[1]}`
        ).toBe(true);
      }
      expect(content).not.toMatch(/@\/(server|client)\//);
    }

    const serverRoot = path.join(ROOT_DIR, "server");
    for (const file of collectSourceFiles(serverRoot)) {
      const content = fs.readFileSync(file, "utf8");
      const matches = content.matchAll(/from\s+["'](\.[^"']+)["']/g);
      for (const m of matches) {
        const resolved = path.resolve(path.dirname(file), m[1]);
        expect(
          resolved.startsWith(serverRoot + path.sep) || resolved === serverRoot,
          `${path.relative(ROOT_DIR, file)} escapes /server via ${m[1]}`
        ).toBe(true);
      }
      expect(content).not.toMatch(/@\//);
    }
  });

  it("includes standalone manifests, Vercel config, and moved public assets", () => {
    expect(fs.existsSync(path.join(ROOT_DIR, "client", "package.json"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT_DIR, "client", "tsconfig.json"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT_DIR, "client", "next.config.ts"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT_DIR, "client", "vercel.json"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT_DIR, "vercel.json"))).toBe(true);

    const rootVercel = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "vercel.json"), "utf8")) as {
      outputDirectory?: string;
      buildCommand?: string;
      framework?: string;
    };
    expect(rootVercel.framework).toBe("nextjs");
    expect(rootVercel.outputDirectory).toBe("client/.next");
    expect(rootVercel.buildCommand).toContain("client");
    expect(
      fs.existsSync(path.join(ROOT_DIR, "client", "public", "audio-capture-worklet.js"))
    ).toBe(true);
    expect(fs.existsSync(path.join(ROOT_DIR, "client", "public", "window-icon.png"))).toBe(true);

    expect(fs.existsSync(path.join(ROOT_DIR, "server", "package.json"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT_DIR, "server", "tsconfig.json"))).toBe(true);
    expect(fs.existsSync(path.join(ROOT_DIR, "server", "server.ts"))).toBe(true);
  });

  it("validates CORS origins array with Vercel production, local fallbacks, and wildcard previews", () => {
    expect(parseAllowedCorsOrigins("", "")).toEqual([...DEFAULT_ALLOWED_CORS_ORIGINS]);
    expect(parseAllowedCorsOrigins("*", "")).toBeNull();

    const allowed = parseAllowedCorsOrigins(
      "https://asleai-3.vercel.app/, https://*.vercel.app",
      "https://app.quickround.ai/"
    );
    expect(allowed).toEqual([
      ...DEFAULT_ALLOWED_CORS_ORIGINS,
      "https://*.vercel.app",
      "https://app.quickround.ai"
    ]);

    expect(isAllowedCorsOrigin("https://asleai-3.vercel.app", allowed)).toBe(true);
    expect(isAllowedCorsOrigin("http://localhost:3000", allowed)).toBe(true);
    expect(isAllowedCorsOrigin("http://127.0.0.1:3000", allowed)).toBe(true);
    expect(isAllowedCorsOrigin("https://preview-123.vercel.app", allowed)).toBe(true);
    expect(isAllowedCorsOrigin("https://app.quickround.ai", allowed)).toBe(true);
    expect(isAllowedCorsOrigin("http://asleai-3.vercel.app", allowed)).toBe(false);
    expect(isAllowedCorsOrigin("https://evil.example.com", allowed)).toBe(false);
    expect(isAllowedCorsOrigin(undefined, allowed)).toBe(true);
  });

  it("maps frontend API and WebSocket URLs across Vercel and Render cleanly with local fallback", () => {
    expect(normalizeBackendBaseUrl("https://quickroundai.onrender.com/")).toBe(
      "https://quickroundai.onrender.com"
    );
    expect(
      resolveBackendBaseUrl({
        windowLocation: { protocol: "https:", host: "asleai-3.vercel.app" }
      })
    ).toBe(PRODUCTION_BACKEND_URL);
    expect(apiUrl("/api/auth/me", "https://quickroundai.onrender.com/")).toBe(
      "https://quickroundai.onrender.com/api/auth/me"
    );
    expect(
      wsUrl("/ws/listen?token=xyz", {
        overrideBaseUrl: "https://quickroundai.onrender.com/"
      })
    ).toBe("wss://quickroundai.onrender.com/ws/listen?token=xyz");
  });
});

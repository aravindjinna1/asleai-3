"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Plus, RefreshCw, ShieldAlert, Trash2, X } from "lucide-react";
import type {
  DesktopPlatform,
  DesktopReleaseChannel,
  DesktopReleaseItem,
  DesktopUpdateCheckResult
} from "@/shared/admin";
import { authFetch } from "../../lib/api-client";
import { apiUrl } from "../../lib/backend-url";

interface ReleaseFormState {
  mode: "create" | "edit";
  id?: string;
  version: string;
  title: string;
  channel: DesktopReleaseChannel;
  platforms: DesktopPlatform[];
  releaseNotes: string;
  downloadUrl: string;
  checksumSha256: string;
  isLatest: boolean;
  mandatory: boolean;
  minSupportedVersion: string;
  isActive: boolean;
}

function emptyReleaseForm(): ReleaseFormState {
  return {
    mode: "create",
    version: "",
    title: "",
    channel: "stable",
    platforms: ["windows", "macos", "linux"],
    releaseNotes: "",
    downloadUrl: "https://quickround.ai/downloads/QuickRoundAI-latest",
    checksumSha256: "",
    isLatest: true,
    mandatory: false,
    minSupportedVersion: "1.0.0",
    isActive: true
  };
}

function releaseToForm(item: DesktopReleaseItem): ReleaseFormState {
  return {
    mode: "edit",
    id: item.id,
    version: item.version,
    title: item.title,
    channel: item.channel,
    platforms: [...item.platforms],
    releaseNotes: item.releaseNotes,
    downloadUrl: item.downloadUrl,
    checksumSha256: item.checksumSha256 || "",
    isLatest: item.isLatest,
    mandatory: item.mandatory,
    minSupportedVersion: item.minSupportedVersion || "",
    isActive: item.isActive
  };
}

export function AdminDesktopUpdatesTab({
  onToast
}: {
  onToast: (msg: string, tone?: "success" | "error") => void;
}) {
  const [releases, setReleases] = useState<DesktopReleaseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ReleaseFormState | null>(null);

  const [probeVersion, setProbeVersion] = useState("1.0.0");
  const [probeResult, setProbeResult] = useState<DesktopUpdateCheckResult | null>(null);

  const loadReleases = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch("/api/admin/desktop-releases", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        releases?: DesktopReleaseItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Failed to load desktop versions.");
      setReleases(data.releases || []);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load releases.", "error");
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadReleases();
  }, [loadReleases]);

  async function handleSaveRelease(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const payload = {
        version: form.version.trim(),
        title: form.title.trim(),
        channel: form.channel,
        platforms: form.platforms,
        releaseNotes: form.releaseNotes.trim(),
        downloadUrl: form.downloadUrl.trim(),
        checksumSha256: form.checksumSha256.trim(),
        isLatest: form.isLatest,
        mandatory: form.mandatory,
        minSupportedVersion: form.minSupportedVersion.trim(),
        isActive: form.isActive
      };
      const url =
        form.mode === "create"
          ? "/api/admin/desktop-releases"
          : `/api/admin/desktop-releases/${encodeURIComponent(form.id || "")}`;
      const res = await authFetch(url, {
        method: form.mode === "create" ? "POST" : "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = (await res.json()) as { ok?: boolean; release?: DesktopReleaseItem; error?: string };
      if (!res.ok || !data.release) throw new Error(data.error || "Failed to save release.");
      setForm(null);
      await loadReleases();
      onToast(`Saved desktop version v${data.release.version}.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Save failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleSetLatest(rel: DesktopReleaseItem) {
    try {
      const res = await authFetch(`/api/admin/desktop-releases/${encodeURIComponent(rel.id)}/set-latest`, {
        method: "POST"
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to set latest release.");
      await loadReleases();
      onToast(`v${rel.version} (${rel.channel}) is now marked as Latest.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Update failed.", "error");
    }
  }

  async function handleToggleMandatory(rel: DesktopReleaseItem) {
    try {
      const res = await authFetch(`/api/admin/desktop-releases/${encodeURIComponent(rel.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mandatory: !rel.mandatory })
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Failed to toggle mandatory flag.");
      await loadReleases();
      onToast(
        `v${rel.version} mandatory update ${!rel.mandatory ? "enabled" : "disabled"}.`,
        "success"
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Update failed.", "error");
    }
  }

  async function handleDelete(rel: DesktopReleaseItem) {
    try {
      const res = await authFetch(`/api/admin/desktop-releases/${encodeURIComponent(rel.id)}`, {
        method: "DELETE"
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Delete failed.");
      await loadReleases();
      onToast(`Deleted desktop release v${rel.version}.`, "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Delete failed.", "error");
    }
  }

  async function handleCheckClientUpdate(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await fetch(
        apiUrl(
          `/api/desktop/latest?version=${encodeURIComponent(probeVersion.trim() || "0.0.0")}&channel=stable`
        ),
        { cache: "no-store" }
      );
      const data = (await res.json()) as DesktopUpdateCheckResult & { ok?: boolean; error?: string };
      if (!res.ok) throw new Error(data.error || "Update check failed.");
      setProbeResult(data);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Update check failed.", "error");
    }
  }

  function togglePlatform(plat: DesktopPlatform) {
    if (!form) return;
    const exists = form.platforms.includes(plat);
    const next = exists ? form.platforms.filter((p) => p !== plat) : [...form.platforms, plat];
    if (next.length === 0) return;
    setForm({ ...form, platforms: next });
  }

  const latestStable =
    releases.find((r) => r.channel === "stable" && r.isLatest && r.isActive) ||
    releases.find((r) => r.isLatest) ||
    null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Desktop App Updates</h2>
          <p className="text-xs text-slate-500">
            Publish desktop versions, edit release notes, mark the latest build, and enforce mandatory updates.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReleases()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Sync</span>
          </button>
          <button
            type="button"
            onClick={() => setForm(emptyReleaseForm())}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Publish Version</span>
          </button>
        </div>
      </div>

      {/* Latest Version Banner + Client Update Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-600">
              Active Latest Stable Version
            </span>
            {latestStable && (
              <span
                className={`text-[11px] font-mono font-semibold ${
                  latestStable.mandatory ? "text-rose-600" : "text-emerald-700"
                }`}
              >
                {latestStable.mandatory ? "MANDATORY UPDATE" : "OPTIONAL UPDATE"}
              </span>
            )}
          </div>
          {latestStable ? (
            <>
              <div className="flex flex-wrap items-baseline gap-2.5">
                <span className="text-2xl font-bold font-mono text-slate-900">
                  v{latestStable.version}
                </span>
                <span className="text-sm font-medium text-slate-700">{latestStable.title}</span>
              </div>
              <pre className="text-xs text-slate-600 whitespace-pre-wrap font-sans bg-slate-50 border border-slate-200/80 rounded-lg p-3">
                {latestStable.releaseNotes}
              </pre>
              <div className="text-[11px] font-mono text-slate-500">
                Min supported: v{latestStable.minSupportedVersion || "1.0.0"} · Platforms:{" "}
                {latestStable.platforms.join(", ")}
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500">
              No active stable desktop release is marked as latest yet.
            </p>
          )}
        </div>

        <form
          onSubmit={handleCheckClientUpdate}
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs"
        >
          <h3 className="text-sm font-semibold text-slate-900">Test Client Update Check</h3>
          <p className="text-slate-500">
            Simulate what an installed Electron client receives from the public update endpoint.
          </p>
          <div className="flex gap-2">
            <input
              type="text"
              value={probeVersion}
              onChange={(e) => setProbeVersion(e.target.value)}
              placeholder="1.0.0"
              className="flex-1 px-3 py-2 rounded-lg border border-slate-200 font-mono"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 text-white font-semibold cursor-pointer"
            >
              Check
            </button>
          </div>
          {probeResult && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1">
              <div className="font-mono font-semibold text-slate-900">
                {probeResult.updateAvailable
                  ? `Update available → v${probeResult.latestRelease?.version}`
                  : `Up to date (v${probeResult.currentVersion})`}
              </div>
              <div className="text-[11px] text-slate-600">
                Mandatory prompt:{" "}
                <span className="font-mono font-semibold">
                  {probeResult.mandatory ? "YES (blocked until updated)" : "No (optional)"}
                </span>
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Versions Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">Version &amp; Title</th>
                <th className="py-3 px-4 font-semibold">Channel &amp; OS</th>
                <th className="py-3 px-4 font-semibold">Release Notes</th>
                <th className="py-3 px-4 font-semibold">Mandatory</th>
                <th className="py-3 px-4 font-semibold">Latest</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && releases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Loading desktop releases from database...
                  </td>
                </tr>
              ) : releases.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    No desktop app versions published yet.
                  </td>
                </tr>
              ) : (
                releases.map((rel) => (
                  <tr key={rel.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-bold text-slate-900">v{rel.version}</div>
                      <div className="text-slate-600">{rel.title}</div>
                      {rel.minSupportedVersion && (
                        <div className="font-mono text-[11px] text-slate-400">
                          min: v{rel.minSupportedVersion}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-mono font-semibold text-slate-800">{rel.channel}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {rel.platforms.join(", ")}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 max-w-xs">
                      <div className="text-slate-600 line-clamp-2 whitespace-pre-line">
                        {rel.releaseNotes}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => void handleToggleMandatory(rel)}
                        className={`inline-flex items-center gap-1 font-mono font-semibold cursor-pointer ${
                          rel.mandatory ? "text-rose-600" : "text-slate-500"
                        }`}
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{rel.mandatory ? "mandatory" : "optional"}</span>
                      </button>
                    </td>
                    <td className="py-3.5 px-4">
                      {rel.isLatest ? (
                        <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>latest</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleSetLatest(rel)}
                          className="px-2 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-700 font-medium cursor-pointer"
                        >
                          Set Latest
                        </button>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => setForm(releaseToForm(rel))}
                        className="px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-slate-800 font-medium cursor-pointer"
                      >
                        Edit Notes
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(rel)}
                        aria-label={`Delete v${rel.version}`}
                        className="p-1.5 rounded border border-rose-200 hover:bg-rose-50 text-rose-600 cursor-pointer align-middle"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Desktop Release Modal */}
      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 overflow-y-auto">
          <form
            onSubmit={handleSaveRelease}
            className="w-full max-w-xl bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs my-8"
          >
            <div className="flex items-start justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {form.mode === "create"
                    ? "Publish Desktop App Release"
                    : `Edit Release v${form.version}`}
                </h3>
                <p className="text-slate-500">
                  Desktop clients check the latest release version and mandatory flag on launch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setForm(null)}
                aria-label="Close release modal"
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Version (SemVer)</label>
                <input
                  type="text"
                  required
                  value={form.version}
                  onChange={(e) => setForm({ ...form, version: e.target.value })}
                  placeholder="1.2.0"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Channel</label>
                <select
                  value={form.channel}
                  onChange={(e) =>
                    setForm({ ...form, channel: e.target.value as DesktopReleaseChannel })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="stable">Stable</option>
                  <option value="beta">Beta</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Release Title</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="Faster Whisper VAD & Live Pricing Sync"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Download / Installer URL</label>
                <input
                  type="text"
                  value={form.downloadUrl}
                  onChange={(e) => setForm({ ...form, downloadUrl: e.target.value })}
                  placeholder="https://quickround.ai/downloads/..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Minimum Supported Version
                </label>
                <input
                  type="text"
                  value={form.minSupportedVersion}
                  onChange={(e) => setForm({ ...form, minSupportedVersion: e.target.value })}
                  placeholder="1.0.0"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <span className="block font-medium text-slate-700 mb-1.5">Target Platforms</span>
                <div className="flex flex-wrap gap-4">
                  {(["windows", "macos", "linux"] as DesktopPlatform[]).map((plat) => (
                    <label key={plat} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.platforms.includes(plat)}
                        onChange={() => togglePlatform(plat)}
                        className="w-4 h-4 accent-indigo-600"
                      />
                      <span className="capitalize">{plat}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-medium text-slate-700 mb-1">Release Notes</label>
                <textarea
                  rows={4}
                  required
                  value={form.releaseNotes}
                  onChange={(e) => setForm({ ...form, releaseNotes: e.target.value })}
                  placeholder="List bug fixes, improvements, and highlights..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap gap-5 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isLatest}
                    onChange={(e) => setForm({ ...form, isLatest: e.target.checked })}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>Set as Latest Release</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.mandatory}
                    onChange={(e) => setForm({ ...form, mandatory: e.target.checked })}
                    className="w-4 h-4 accent-rose-600"
                  />
                  <span>Mandatory Update (force client upgrade)</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="w-4 h-4 accent-indigo-600"
                  />
                  <span>Published / Active</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Release"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

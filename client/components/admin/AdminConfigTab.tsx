"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Save } from "lucide-react";
import { BETA_FEATURE_CATALOG, type ProductConfigDoc } from "@/shared/admin";
import { authFetch } from "../../lib/api-client";

export function AdminConfigTab({
  onToast
}: {
  onToast: (msg: string, tone?: "success" | "error") => void;
}) {
  const [config, setConfig] = useState<ProductConfigDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const res = await authFetch("/api/admin/config", { cache: "no-store" });
      const data = (await res.json()) as { ok?: boolean; config?: ProductConfigDoc; error?: string };
      if (!res.ok || !data.config) throw new Error(data.error || "Failed to load configuration.");
      setConfig(data.config);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Failed to load configuration.", "error");
    } finally {
      setLoading(false);
    }
  }, [onToast]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    try {
      const res = await authFetch("/api/admin/config", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          features: config.features,
          limits: config.limits,
          maintenance: config.maintenance,
          announcement: config.announcement,
          defaults: config.defaults,
          enabledGlobalBetaFeatures: config.enabledGlobalBetaFeatures
        })
      });
      const data = (await res.json()) as { ok?: boolean; config?: ProductConfigDoc; error?: string };
      if (!res.ok || !data.config) throw new Error(data.error || "Failed to save configuration.");
      setConfig(data.config);
      onToast("Product configuration saved & synced live across active sessions!", "success");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Save failed.", "error");
    } finally {
      setSaving(false);
    }
  }

  if (loading || !config) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-xs text-slate-500">
        Loading product configuration...
      </div>
    );
  }

  const featureItems: { key: keyof ProductConfigDoc["features"]; label: string; desc: string }[] = [
    {
      key: "audioListenEnabled",
      label: "System Audio Listen",
      desc: "Allow users to transcribe live system speaker audio in Workspace"
    },
    {
      key: "outsideMicEnabled",
      label: "Outside Mic Capture",
      desc: "Allow microphone transcription mode in Workspace"
    },
    {
      key: "screenOcrEnabled",
      label: "Screen Read & OCR",
      desc: "Enable silent screen capture & local OCR region extraction"
    },
    {
      key: "browserBridgeEnabled",
      label: "Live AI Response Engine",
      desc: "Enable automated Quick Round AI response routing & continuity recovery"
    },
    {
      key: "homeAssistantEnabled",
      label: "Homepage Support Chatbot",
      desc: "Display bottom-right assistant widget on landing page"
    },
    {
      key: "googleOAuthEnabled",
      label: "Google OAuth Sign-In",
      desc: "Permit Firebase Google login/signup on authentication page"
    },
    {
      key: "publicRegistrationEnabled",
      label: "Public User Registration",
      desc: "Allow new non-admin accounts to sign up"
    }
  ];

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Product Configuration</h2>
          <p className="text-xs text-slate-500">
            Control features, usage limits, maintenance mode, announcements, defaults, and beta rollouts without code changes.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadConfig()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Reload</span>
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-indigo-600 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Saving..." : "Save & Broadcast"}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        {/* Feature Flags */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Enable / Disable Features</h3>
          <div className="divide-y divide-slate-100">
            {featureItems.map((item) => (
              <label
                key={item.key}
                className="flex items-start justify-between gap-3 py-3 cursor-pointer"
              >
                <div>
                  <div className="font-semibold text-slate-900">{item.label}</div>
                  <div className="text-[11px] text-slate-500">{item.desc}</div>
                </div>
                <input
                  type="checkbox"
                  checked={config.features[item.key]}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      features: { ...config.features, [item.key]: e.target.checked }
                    })
                  }
                  className="mt-1 w-4 h-4 accent-indigo-600 cursor-pointer"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Usage Limits */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Global Usage Limits</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Default Trial Hours
              </label>
              <input
                type="number"
                min={0.25}
                step={0.25}
                value={config.limits.defaultTrialHours}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    limits: { ...config.limits, defaultTrialHours: Number(e.target.value) }
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Default Trial Validity (Days)
              </label>
              <input
                type="number"
                min={1}
                value={config.limits.defaultTrialDays}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    limits: { ...config.limits, defaultTrialDays: Number(e.target.value) }
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Max Attachments / Message
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={config.limits.maxAttachmentsPerMessage}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    limits: { ...config.limits, maxAttachmentsPerMessage: Number(e.target.value) }
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Max Chats Per User
              </label>
              <input
                type="number"
                min={5}
                value={config.limits.maxChatsPerUser}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    limits: { ...config.limits, maxChatsPerUser: Number(e.target.value) }
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Free Daily OCR Limit
              </label>
              <input
                type="number"
                min={1}
                value={config.limits.freeDailyOcrLimit}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    limits: { ...config.limits, freeDailyOcrLimit: Number(e.target.value) }
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h4 className="font-semibold text-slate-900">Default Workspace Settings</h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Default Answer Style</label>
                <select
                  value={config.defaults.defaultAnswerStyle}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      defaults: { ...config.defaults, defaultAnswerStyle: e.target.value }
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="deep_technical">Deep Technical</option>
                  <option value="concise_bullet">Concise Bullet</option>
                  <option value="star_behavioral">STAR Behavioral</option>
                  <option value="system_design">System Design</option>
                </select>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer py-2">
                <input
                  type="checkbox"
                  checked={config.defaults.defaultAutoSendOnSilence}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      defaults: { ...config.defaults, defaultAutoSendOnSilence: e.target.checked }
                    })
                  }
                  className="w-4 h-4 accent-indigo-600"
                />
                <span className="font-medium text-slate-800">
                  Enable Auto-Send on Silence by default
                </span>
              </label>
            </div>
          </div>
        </section>

        {/* Maintenance Mode & Live Announcements */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Maintenance Mode</h3>
                <p className="text-[11px] text-slate-500">
                  Pauses customer Workspace access while Admin remains unlocked.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.maintenance.enabled}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    maintenance: { ...config.maintenance, enabled: e.target.checked }
                  })
                }
                className="w-4 h-4 accent-rose-600 cursor-pointer"
              />
            </div>
            <textarea
              rows={2}
              value={config.maintenance.message}
              onChange={(e) =>
                setConfig({
                  ...config,
                  maintenance: { ...config.maintenance, message: e.target.value }
                })
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200"
              placeholder="Maintenance notice shown to users..."
            />
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Live Announcement Banner</h3>
                <p className="text-[11px] text-slate-500">
                  Displays immediately across landing page and user workspaces.
                </p>
              </div>
              <input
                type="checkbox"
                checked={config.announcement.enabled}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    announcement: { ...config.announcement, enabled: e.target.checked }
                  })
                }
                className="w-4 h-4 accent-indigo-600 cursor-pointer"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <input
                  type="text"
                  value={config.announcement.text}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      announcement: { ...config.announcement, text: e.target.value }
                    })
                  }
                  placeholder="Enter live banner message..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200"
                />
              </div>
              <div>
                <select
                  value={config.announcement.tone}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      announcement: {
                        ...config.announcement,
                        tone: e.target.value as "info" | "promo" | "warning"
                      }
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white"
                >
                  <option value="info">Info</option>
                  <option value="promo">Promo</option>
                  <option value="warning">Warning</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* Global Beta Features Rollout */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Beta Features (Global Rollout)
            </h3>
            <p className="text-[11px] text-slate-500">
              Enable a beta capability globally here, or grant access to selected users individually in the Users tab.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {BETA_FEATURE_CATALOG.map((feat) => {
              const checked = config.enabledGlobalBetaFeatures.includes(feat.key);
              return (
                <label
                  key={feat.key}
                  className="flex items-start justify-between gap-3 py-3 cursor-pointer"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{feat.label}</div>
                    <div className="text-[11px] text-slate-500">{feat.description}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? config.enabledGlobalBetaFeatures.filter((k) => k !== feat.key)
                        : [...config.enabledGlobalBetaFeatures, feat.key];
                      setConfig({ ...config, enabledGlobalBetaFeatures: next });
                    }}
                    className="mt-1 w-4 h-4 accent-indigo-600 cursor-pointer"
                  />
                </label>
              );
            })}
          </div>
        </section>
      </div>
    </form>
  );
}

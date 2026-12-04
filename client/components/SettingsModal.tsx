"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Upload, X } from "lucide-react";
import { DEFAULT_INTERVIEW_TEMPLATE } from "@/shared/interview-helpers";
import type { ApiKeysMap, TemplateSettings } from "@/shared/types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: TemplateSettings;
  apiKeys: ApiKeysMap;
  onSave: (payload: {
    templateSettings: Partial<TemplateSettings>;
    apiKeys: ApiKeysMap;
  }) => Promise<void>;
}

export function SettingsModal(props: SettingsModalProps) {
  const resumeUploadRef = useRef<HTMLInputElement | null>(null);
  const [role, setRole] = useState(props.settings.role);
  const [experience, setExperience] = useState(props.settings.experience);
  const [companyName, setCompanyName] = useState(props.settings.companyName);
  const [techStack, setTechStack] = useState(props.settings.techStack);
  const [keyDetails, setKeyDetails] = useState(props.settings.keyDetails);
  const [resumeText, setResumeText] = useState(props.settings.resumeText);
  const [jobDescription, setJobDescription] = useState(props.settings.jobDescription);
  const [customTemplate, setCustomTemplate] = useState(
    props.settings.customTemplate || DEFAULT_INTERVIEW_TEMPLATE
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!props.open) return;
    setRole(props.settings.role || "");
    setExperience(props.settings.experience || "");
    setCompanyName(props.settings.companyName || "");
    setTechStack(props.settings.techStack || "");
    setKeyDetails(props.settings.keyDetails || "");
    setResumeText(props.settings.resumeText || "");
    setJobDescription(props.settings.jobDescription || "");
    setCustomTemplate(props.settings.customTemplate || DEFAULT_INTERVIEW_TEMPLATE);
    setErrorMsg("");
  }, [props.open, props.settings]);

  if (!props.open) return null;

  async function handleResumeFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setResumeText(content.slice(0, 10000));
    } catch {
      setErrorMsg("Could not read resume text file.");
    }
    e.target.value = "";
  }

  function clearProfileFields() {
    setRole("");
    setExperience("");
    setCompanyName("");
    setTechStack("");
    setKeyDetails("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg("");
    try {
      await props.onSave({
        templateSettings: {
          role,
          experience,
          companyName,
          techStack,
          keyDetails,
          resumeText,
          jobDescription,
          customTemplate
        },
        apiKeys: props.apiKeys
      });
      props.onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save settings.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-sm overflow-hidden">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        className="w-full max-w-[680px] max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] bg-[#16181e]/94 backdrop-blur-xl rounded-2xl sm:rounded-3xl shadow-[0_28px_70px_-18px_rgba(0,0,0,0.72)] ring-1 ring-white/12 text-white flex flex-col overflow-hidden"
      >
        <div className="px-3.5 py-3 sm:px-5 sm:py-4 border-b border-white/10 flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 id="settings-modal-title" className="font-landing-display text-sm sm:text-base font-semibold text-white">
              Interview Profile &amp; Resume Settings
            </h2>
            <p className="text-[11px] sm:text-xs text-[#cbd5e1] truncate sm:whitespace-normal">
              Personalizes technical examples, behavioral STAR answers, and response formatting.
            </p>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close settings modal"
            className="p-2 rounded-xl bg-white/[0.06] text-[#cbd5e1] hover:text-white hover:bg-white/15 ring-1 ring-white/10 cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto custom-scroll p-3.5 sm:p-5 space-y-4 sm:space-y-5 text-xs">
          {errorMsg && (
            <div className="rounded-xl ring-1 ring-[#fb7185]/60 bg-[#4c0519]/85 px-3 py-2 text-[#fecdd3] font-medium">
              {errorMsg}
            </div>
          )}

          {/* Profile grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-landing-display text-sm font-semibold text-white">
                Candidate Profile
              </h3>
              <button
                type="button"
                onClick={clearProfileFields}
                className="text-[11px] font-medium text-[#cbd5e1] hover:text-white cursor-pointer transition-colors"
              >
                Clear Fields
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[#e2e8f0] font-medium mb-1">Target Role</label>
                <input
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="Senior MERN / Full-Stack Engineer"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.07] ring-1 ring-white/14 text-white placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
                />
              </div>
              <div>
                <label className="block text-[#e2e8f0] font-medium mb-1">Years of Experience</label>
                <input
                  type="text"
                  value={experience}
                  onChange={(e) => setExperience(e.target.value)}
                  placeholder="4+ years"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.07] ring-1 ring-white/14 text-white placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
                />
              </div>
              <div>
                <label className="block text-[#e2e8f0] font-medium mb-1">Target Company</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Company or team name"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.07] ring-1 ring-white/14 text-white placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
                />
              </div>
              <div>
                <label className="block text-[#e2e8f0] font-medium mb-1">Core Tech Stack</label>
                <input
                  type="text"
                  value={techStack}
                  onChange={(e) => setTechStack(e.target.value)}
                  placeholder="Next.js, TypeScript, Node.js, MongoDB, Redis"
                  className="w-full px-3 py-2 rounded-xl bg-white/[0.07] ring-1 ring-white/14 text-white placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[#e2e8f0] font-medium mb-1">Key Projects &amp; Metrics</label>
              <textarea
                rows={2}
                value={keyDetails}
                onChange={(e) => setKeyDetails(e.target.value)}
                placeholder="Mention 1-2 real projects and measurable impact..."
                className="w-full px-3 py-2 rounded-xl bg-white/[0.07] ring-1 ring-white/14 text-white placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
              />
            </div>
          </div>

          {/* Resume & JD */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-landing-display text-sm font-semibold text-white">
                Resume Highlights
              </label>
              <div>
                <input
                  ref={resumeUploadRef}
                  type="file"
                  accept=".txt,.md,text/plain"
                  className="hidden"
                  onChange={(e) => void handleResumeFile(e)}
                />
                <button
                  type="button"
                  onClick={() => resumeUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#a78bfa]/20 hover:bg-[#a78bfa]/30 ring-1 ring-[#a78bfa]/45 text-[11px] font-semibold text-[#e9d5ff] cursor-pointer transition-all"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload .txt / .md</span>
                </button>
              </div>
            </div>
            <textarea
              rows={4}
              value={resumeText}
              onChange={(e) => setResumeText(e.target.value)}
              placeholder="Paste key bullet points from your resume..."
              className="w-full px-3 py-2 rounded-xl bg-white/[0.07] ring-1 ring-white/14 text-white placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
            />

            <div>
              <label className="block text-[#e2e8f0] font-medium mb-1">Target Job Description (JD)</label>
              <textarea
                rows={3}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the job requirements or role description..."
                className="w-full px-3 py-2 rounded-xl bg-white/[0.07] ring-1 ring-white/14 text-white placeholder:text-[#9ca3af] focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
              />
            </div>
          </div>

          {/* Custom Instruction Template */}
          <div className="pt-4 border-t border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-landing-display text-sm font-semibold text-white">
                Deep Technical Custom Template
              </label>
              <button
                type="button"
                onClick={() => setCustomTemplate(DEFAULT_INTERVIEW_TEMPLATE)}
                className="text-[11px] font-semibold text-[#c4b5fd] hover:text-white cursor-pointer transition-colors"
              >
                Reset Default
              </button>
            </div>
            <textarea
              rows={4}
              value={customTemplate}
              onChange={(e) => setCustomTemplate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/[0.07] ring-1 ring-white/14 font-mono text-[11px] text-white focus:outline-none focus:ring-2 focus:ring-[#a78bfa]"
            />
          </div>
          </div>

          <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-end gap-2.5 bg-black/25 shrink-0">
            <button
              type="button"
              onClick={props.onClose}
              className="px-4 py-2 rounded-xl ring-1 ring-white/15 bg-white/[0.07] hover:bg-white/[0.14] text-xs font-medium text-[#e2e8f0] hover:text-white cursor-pointer transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] disabled:opacity-50 text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(124,58,237,0.5)] cursor-pointer transition-all"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Save Settings</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

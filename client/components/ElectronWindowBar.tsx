"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Eye, EyeOff, X } from "lucide-react";

export function ElectronWindowBar() {
  const pathname = usePathname();
  const [framelessDesktop, setFramelessDesktop] = useState(false);
  const [windowHidden, setWindowHidden] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const desktop = window.aiBridgeDesktop;
    const supported = Boolean(
      desktop?.isElectron &&
        typeof desktop.toggleWindow === "function" &&
        typeof desktop.closeWindow === "function"
    );
    setFramelessDesktop(supported);
    if (!supported) {
      document.documentElement.classList.remove("qr-electron-frameless");
      return;
    }

    document.documentElement.classList.add("qr-electron-frameless");
    let cancelled = false;

    void desktop?.getWindowVisibility?.().then((res) => {
      if (!cancelled && res?.ok) {
        setWindowHidden(Boolean(res.hidden));
      }
    }).catch(() => {});

    const unsubscribe = desktop?.onWindowVisibilityChange?.((payload) => {
      setWindowHidden(Boolean(payload?.hidden));
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
      document.documentElement.classList.remove("qr-electron-frameless");
    };
  }, []);

  if (!framelessDesktop) {
    return null;
  }

  const onWorkspace = Boolean(pathname && pathname.startsWith("/workspace"));

  function handleToggleWindow() {
    void window.aiBridgeDesktop?.toggleWindow?.().then((res) => {
      if (res?.ok) {
        setWindowHidden(Boolean(res.hidden));
      }
    }).catch(() => {});
  }

  function handleCloseWindow() {
    void window.aiBridgeDesktop?.closeWindow?.().catch(() => {});
  }

  return (
    <div
      data-testid="electron-window-bar"
      style={{ backgroundColor: "rgba(14, 16, 22, var(--ws-chrome-alpha, 0.94))" }}
      className="qr-electron-drag fixed top-0 inset-x-0 z-[120] h-8 backdrop-blur-xl border-b border-white/10 px-2.5 flex items-center justify-between gap-2 select-none"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span
          aria-hidden="true"
          className="w-2 h-2 rounded-full bg-gradient-to-tr from-[#7c3aed] to-[#c4b5fd] shadow-[0_0_8px_rgba(167,139,250,0.6)] shrink-0"
        />
        <span className="font-landing-sans text-[11.5px] font-semibold tracking-tight text-[#cbd5e1] truncate">
          Quick Round AI
        </span>
      </div>

      <div className="qr-electron-no-drag flex items-center gap-1.5 shrink-0">
        {onWorkspace && (
          <button
            type="button"
            onClick={handleToggleWindow}
            data-testid="electron-window-toggle-btn"
            aria-label={windowHidden ? "Show overlay window (Ctrl+/)" : "Hide overlay window (Ctrl+/)"}
            title="Show / Hide window (Ctrl+/ · Alt+H)"
            className="inline-flex items-center gap-1.5 h-[22px] px-2.5 rounded-lg bg-white/[0.07] hover:bg-[#7c3aed]/30 active:bg-[#7c3aed]/40 ring-1 ring-white/12 hover:ring-[#a78bfa]/75 text-[11px] font-semibold text-[#e2e8f0] hover:text-white shadow-[0_2px_8px_-2px_rgba(0,0,0,0.4)] transition-all cursor-pointer whitespace-nowrap"
          >
            {windowHidden ? (
              <Eye className="w-3 h-3 text-[#a78bfa] shrink-0" />
            ) : (
              <EyeOff className="w-3 h-3 text-[#c4b5fd] shrink-0" />
            )}
            <span>Show/Hide</span>
          </button>
        )}

        <button
          type="button"
          onClick={handleCloseWindow}
          data-testid="electron-window-close-btn"
          aria-label="Close application"
          title="Close Quick Round AI (Ctrl+Q)"
          className="inline-flex items-center justify-center w-7 h-[22px] rounded-lg bg-white/[0.04] hover:bg-[#e11d48] ring-1 ring-white/10 hover:ring-[#fb7185]/70 text-[#cbd5e1] hover:text-white transition-all cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

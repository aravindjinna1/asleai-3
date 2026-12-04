"use client";

import type { CSSProperties } from "react";
import { Contrast } from "lucide-react";
import {
  MAX_WORKSPACE_OPACITY,
  MIN_WORKSPACE_OPACITY,
  formatWorkspaceOpacityPercent,
  getWorkspaceOpacityProgressPct
} from "@/shared/workspace-opacity";

interface OpacityRangeControlProps {
  opacity: number;
  onChange: (value: number) => void;
  variant: "header" | "drawer";
}

export function OpacityRangeControl(props: OpacityRangeControlProps) {
  const pctLabel = formatWorkspaceOpacityPercent(props.opacity);
  const progressPct = getWorkspaceOpacityProgressPct(props.opacity);
  const sliderStyle = { "--slider-pct": `${progressPct}%` } as CSSProperties;

  if (props.variant === "header") {
    return (
      <div
        data-testid="header-opacity-control"
        title={`Workspace Overlay Opacity (${pctLabel})`}
        className="qr-electron-no-drag inline-flex items-center gap-1 min-[480px]:gap-1.5 sm:gap-2 px-1.5 sm:px-2.5 py-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.09] ring-1 ring-white/14 hover:ring-[#a78bfa]/55 shadow-[0_4px_14px_-6px_rgba(0,0,0,0.4)] transition-all shrink-0"
      >
        <Contrast className="w-3 h-3 min-[480px]:w-3.5 min-[480px]:h-3.5 text-[#c4b5fd] shrink-0" aria-hidden="true" />
        <span className="hidden xl:inline text-[11px] font-medium text-[#e2e8f0] select-none">
          Opacity
        </span>
        <input
          type="range"
          data-testid="header-opacity-slider"
          aria-label="Quick Workspace Overlay Opacity"
          min={MIN_WORKSPACE_OPACITY}
          max={MAX_WORKSPACE_OPACITY}
          step={0.05}
          value={props.opacity}
          style={sliderStyle}
          onChange={(e) => props.onChange(Number(e.target.value))}
          className="qr-opacity-slider w-7 min-[440px]:w-10 min-[480px]:w-12 lg:w-16 xl:w-24 shrink-0"
        />
        <span
          data-testid="header-opacity-value"
          className="font-mono tabular-nums font-semibold text-[10.5px] sm:text-[11px] text-[#c4b5fd] bg-[#a78bfa]/15 ring-1 ring-[#a78bfa]/30 rounded-lg px-1 sm:px-1.5 py-0.5 leading-none shrink-0"
        >
          {pctLabel}
        </span>
      </div>
    );
  }

  return (
    <div
      data-testid="drawer-opacity-control"
      className="rounded-xl bg-white/[0.06] hover:bg-white/[0.09] ring-1 ring-white/14 hover:ring-[#a78bfa]/55 p-3 space-y-2.5 shadow-[0_4px_14px_-6px_rgba(0,0,0,0.4)] transition-all"
    >
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="inline-flex items-center gap-1.5 text-[#e2e8f0] font-medium">
          <Contrast className="w-3.5 h-3.5 text-[#c4b5fd] shrink-0" aria-hidden="true" />
          <span>Workspace Overlay Opacity</span>
        </span>
        <span
          data-testid="drawer-opacity-value"
          className="font-mono tabular-nums font-semibold text-[11px] text-[#c4b5fd] bg-[#a78bfa]/15 ring-1 ring-[#a78bfa]/30 rounded-lg px-1.5 py-0.5 leading-none shrink-0"
        >
          {pctLabel}
        </span>
      </div>
      <input
        type="range"
        data-testid="drawer-opacity-slider"
        aria-label="Workspace Overlay Opacity"
        min={MIN_WORKSPACE_OPACITY}
        max={MAX_WORKSPACE_OPACITY}
        step={0.05}
        value={props.opacity}
        style={sliderStyle}
        onChange={(e) => props.onChange(Number(e.target.value))}
        className="qr-opacity-slider w-full"
      />
    </div>
  );
}

"use client";

export const BRAND_LOGO_SRC = "/assets/aistudio/QuickRoundAi_logo_de24902e.png";

interface BrandLogoProps {
  size?: number;
  variant?: "badge" | "dark" | "plain";
  className?: string;
  alt?: string;
}

export function BrandLogo({
  size = 24,
  variant = "badge",
  className = "",
  alt = ""
}: BrandLogoProps) {
  const frameClass =
    variant === "badge"
      ? "rounded-lg bg-gradient-to-br from-[#0b1120] via-[#1c1538] to-[#3b1270] ring-1 ring-[#7c3aed]/25 shadow-[0_4px_12px_-4px_rgba(91,33,182,0.45)]"
      : variant === "dark"
        ? "rounded-lg bg-[#0e1220]/90 ring-1 ring-white/15"
        : "";

  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center overflow-hidden shrink-0 select-none ${frameClass} ${className}`.trim()}
    >
      <img
        src={BRAND_LOGO_SRC}
        alt={alt}
        aria-hidden={alt === "" ? true : undefined}
        decoding="async"
        className="w-full h-full object-contain scale-[1.82] pointer-events-none select-none"
      />
    </span>
  );
}

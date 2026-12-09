"use client";

import { Mail } from "lucide-react";
import {
  FaFacebookF,
  FaInstagram,
  FaLinkedinIn,
  FaXTwitter,
  FaYoutube
} from "./BrandSvgIcons";

interface SocialLinkItem {
  id: string;
  label: string;
  href: string;
  external: boolean;
  hoverClass: string;
  icon: "x" | "linkedin" | "youtube" | "instagram" | "facebook" | "email";
}

const SOCIAL_ITEMS: readonly SocialLinkItem[] = [
  {
    id: "x",
    label: "Follow Quick Round AI on X",
    href: "https://x.com",
    external: true,
    hoverClass:
      "hover:bg-[#0f172a] hover:text-white hover:shadow-[0_10px_22px_-8px_rgba(15,23,42,0.4)]",
    icon: "x"
  },
  {
    id: "linkedin",
    label: "Connect with Quick Round AI on LinkedIn",
    href: "https://www.linkedin.com",
    external: true,
    hoverClass:
      "hover:bg-[#7c3aed] hover:text-white hover:shadow-[0_10px_22px_-8px_rgba(124,58,237,0.45)]",
    icon: "linkedin"
  },
  {
    id: "youtube",
    label: "Watch Quick Round AI on YouTube",
    href: "https://www.youtube.com",
    external: true,
    hoverClass:
      "hover:bg-[#e11d48] hover:text-white hover:shadow-[0_10px_22px_-8px_rgba(225,29,72,0.45)]",
    icon: "youtube"
  },
  {
    id: "instagram",
    label: "Follow Quick Round AI on Instagram",
    href: "https://www.instagram.com",
    external: true,
    hoverClass:
      "hover:bg-gradient-to-tr hover:from-[#7c3aed] hover:to-[#e11d48] hover:text-white hover:shadow-[0_10px_22px_-8px_rgba(225,29,72,0.4)]",
    icon: "instagram"
  },
  {
    id: "facebook",
    label: "Follow Quick Round AI on Facebook",
    href: "https://www.facebook.com",
    external: true,
    hoverClass:
      "hover:bg-[#6d28d9] hover:text-white hover:shadow-[0_10px_22px_-8px_rgba(109,40,217,0.45)]",
    icon: "facebook"
  },
  {
    id: "email",
    label: "Email Quick Round AI support",
    href: "mailto:support@quickround.ai",
    external: false,
    hoverClass:
      "hover:bg-[#059669] hover:text-white hover:shadow-[0_10px_22px_-8px_rgba(5,150,105,0.45)]",
    icon: "email"
  }
];

function renderSocialIcon(icon: SocialLinkItem["icon"]) {
  switch (icon) {
    case "x":
      return <FaXTwitter className="w-3.5 h-3.5" aria-hidden="true" />;
    case "linkedin":
      return <FaLinkedinIn className="w-3.5 h-3.5" aria-hidden="true" />;
    case "youtube":
      return <FaYoutube className="w-4 h-4" aria-hidden="true" />;
    case "instagram":
      return <FaInstagram className="w-3.5 h-3.5" aria-hidden="true" />;
    case "facebook":
      return <FaFacebookF className="w-3.5 h-3.5" aria-hidden="true" />;
    case "email":
      return <Mail className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

export function SocialLinksRow({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${className}`}
      aria-label="Quick Round AI social channels"
    >
      {SOCIAL_ITEMS.map((item) => (
        <a
          key={item.id}
          href={item.href}
          target={item.external ? "_blank" : undefined}
          rel={item.external ? "noopener noreferrer" : undefined}
          aria-label={item.label}
          title={item.label}
          className={`w-9 h-9 rounded-xl bg-white text-[#475569] shadow-[0_6px_18px_-6px_rgba(15,23,42,0.1),inset_0_0_0_1px_rgba(226,232,240,0.9)] flex items-center justify-center transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${item.hoverClass}`}
        >
          {renderSocialIcon(item.icon)}
        </a>
      ))}
    </div>
  );
}

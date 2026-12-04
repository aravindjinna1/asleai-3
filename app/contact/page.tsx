import type { Metadata } from "next";
import { ContactView } from "@/client/components/ContactView";
import type { ContactCategory } from "@/shared/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contact & 24/7 Support · Quick Round AI",
  description:
    "Reach the Quick Round AI 24/7 support and engineering desk for live audio setup, stealth screen OCR troubleshooting, billing questions, or bug reports."
};

const VALID_CATEGORIES = new Set<ContactCategory>([
  "audio_setup",
  "stealth_ocr",
  "billing_plans",
  "account_access",
  "bug_report",
  "general_inquiry"
]);

interface ContactPageProps {
  searchParams?: Promise<{ category?: string }>;
}

export default async function ContactPage({ searchParams }: ContactPageProps) {
  const params = searchParams ? await searchParams : {};
  const rawCategory = typeof params.category === "string" ? params.category.trim() : "";
  const initialCategory: ContactCategory = VALID_CATEGORIES.has(
    rawCategory as ContactCategory
  )
    ? (rawCategory as ContactCategory)
    : "general_inquiry";

  return <ContactView initialCategory={initialCategory} />;
}

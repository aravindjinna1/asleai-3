import type { Metadata } from "next";
import { ProfileView } from "@/client/components/ProfileView";

export const metadata: Metadata = {
  title: "Profile & Plan Dashboard — Quick Round AI",
  description:
    "View your active Quick Round AI subscription, remaining days, audio listen & OCR usage, billing invoices, interview customizations, and account settings."
};

export default function ProfilePage() {
  return <ProfileView />;
}

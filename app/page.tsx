import { redirect } from "next/navigation";
import { LandingView } from "@/client/components/LandingView";

interface HomePageProps {
  searchParams: Promise<{ resetToken?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = await searchParams;
  if (params?.resetToken) {
    redirect(`/auth?mode=reset&token=${encodeURIComponent(params.resetToken)}`);
  }
  return <LandingView />;
}

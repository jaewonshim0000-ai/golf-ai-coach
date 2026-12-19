import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import * as repo from "@/lib/db/repo";

export const metadata: Metadata = { title: "Set up your profile" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await repo.currentUser();
  if (!user) redirect("/login");

  const profile = await repo.getProfile(user.id);
  if (profile) redirect("/home");

  return <OnboardingFlow />;
}

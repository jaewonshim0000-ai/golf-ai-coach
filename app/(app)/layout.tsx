import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AiConsent } from "@/components/ai-consent";
import { AskAgent } from "@/components/ask/ask-agent";
import { UpgradeProvider } from "@/components/billing/plan";
import { MobileNav, Sidebar } from "@/components/layout/nav";
import { getProvider } from "@/lib/ai/provider";
import { planPrices } from "@/lib/billing/stripe";
import * as repo from "@/lib/db/repo";
import { simpleView } from "@/lib/simple-view";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await repo.currentUser();
  if (!user) {
    // Back to the page they asked for once they have signed in.
    const wanted = (await headers()).get("x-golfdoc-path");
    redirect(wanted && wanted !== "/home" ? `/login?next=${encodeURIComponent(wanted)}` : "/login");
  }

  const [profile, prices] = await Promise.all([repo.getProfile(user.id), planPrices()]);
  if (!profile) redirect("/onboarding");

  return (
    <UpgradeProvider prices={prices}>
      <div className="flex min-h-svh bg-bg" data-simple={simpleView(user, profile) || undefined}>
        <Sidebar mode={repo.mode()} />
        <div className="flex min-w-0 flex-1 flex-col">
          {/*
            The page padding is cancelled by `PageHero`'s negative margin, which is
            how the hero artwork reaches the edges without every page having to
            manage its own layout. Change these and change PageHero with them.
          */}
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-44 pt-[calc(1.25rem+env(safe-area-inset-top))] md:px-8 md:pb-24 md:pt-8">
            {children}
          </main>
          <AskAgent />
          <MobileNav />
          {user.aiConsent === null && getProvider().id === "anthropic" ? <AiConsent /> : null}
        </div>
      </div>
    </UpgradeProvider>
  );
}

import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

import { OpenUpgrade, PlanMessage, UpgradePrompt } from "@/components/billing/plan";
import { MakeDrillForm } from "@/components/practice/personal-drill-forms";
import { PRO_DRILLS_PITCH } from "@/components/practice/personal-drills";
import { ButtonLink, Card, PageHero } from "@/components/ui/primitives";
import { isPro, limitMessage, remaining } from "@/lib/billing/plans";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { PLAIN_CATEGORY, simpleView } from "@/lib/simple-view";

export const metadata: Metadata = { title: "Make my own drill" };
export const dynamic = "force-dynamic";
// The coach thinks for about a minute; give the form's server action room.
export const maxDuration = 300;

export default async function NewPersonalDrillPage() {
  const user = await repo.currentUser();
  if (!user) return null;
  const [billing, state] = await Promise.all([repo.getBilling(user.id), loadPlayerState(user.id)]);
  const left = remaining(billing, "drill");
  const simple = simpleView(user, state.profile);

  // Starting points from their own data; the box stays theirs to edit.
  const suggestions = [
    ...state.weaknesses.slice(0, 2).map((weakness) =>
      simple ? `Help with my ${PLAIN_CATEGORY[weakness.category]}` : `Help me with ${weakness.title.toLowerCase()}`),
    "Something I can do at home",
    "A pressure game to finish practice",
  ];

  return (
    <div className="space-y-5">
      <PageHero
        art="range"
        size="sm"
        eyebrow="Pro · Personal drill"
        title={<>Make my<br />own drill</>}
        description="Your coach designs a new drill from your rounds, swings, practice and what you ask for."
        topLeft={
          <ButtonLink href="/practice/drills/mine" variant="onHero" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> My drills
          </ButtonLink>
        }
      />
      {!isPro(billing.plan) ? (
        <>
          <UpgradePrompt title="Make your own drill" message={PRO_DRILLS_PITCH} plan="pro" />
          <OpenUpgrade title="Make your own drill" message={PRO_DRILLS_PITCH} plan="pro" />
        </>
      ) : left === 0 ? (
        <Card className="p-5 text-[14px] leading-relaxed"><PlanMessage text={limitMessage(billing.plan, "drill")} /></Card>
      ) : (
        <Card className="p-5">
          {/* New golfers start on easy; they can still pick another level. */}
          <MakeDrillForm suggestions={suggestions} left={left} difficulty={simple ? "beginner" : null} />
        </Card>
      )}
    </div>
  );
}

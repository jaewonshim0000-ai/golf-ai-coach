import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";

import { PersonalDrills } from "@/components/practice/personal-drills";
import { ButtonLink, PageHero } from "@/components/ui/primitives";
import * as repo from "@/lib/db/repo";

export const metadata: Metadata = { title: "Personal drills" };
export const dynamic = "force-dynamic";

export default async function PersonalDrillsPage() {
  const user = await repo.currentUser();
  if (!user) return null;
  const [billing, drills] = await Promise.all([repo.getBilling(user.id), repo.getPersonalDrills(user.id)]);

  return (
    <div className="space-y-5">
      <PageHero
        art="range"
        size="sm"
        eyebrow="Pro"
        title={<>Personal<br />drills</>}
        description="Drills that exist only for you."
        topLeft={
          <ButtonLink href="/practice/drills" variant="onHero" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> All drills
          </ButtonLink>
        }
      />
      {/* A heading, not a card, comes first: clear the hero's overlap. */}
      <div className="pt-11">
        <PersonalDrills plan={billing.plan} drills={drills} limit={drills.length} />
      </div>
    </div>
  );
}

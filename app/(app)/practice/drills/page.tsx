import type { Metadata } from "next";

import { DrillLibrary } from "@/components/practice/drill-library";
import { PersonalDrills } from "@/components/practice/personal-drills";
import { ButtonLink, PageHero } from "@/components/ui/primitives";
import * as repo from "@/lib/db/repo";
import { TEST_DRILLS } from "@/lib/practice/tests";
import { SWING_DRILLS } from "@/lib/seed/drills";
import { latestSwingPicks } from "@/lib/swing/picks";

export const metadata: Metadata = { title: "Practice tests" };
export const dynamic = "force-dynamic";

export default async function DrillLibraryPage() {
  const drills = TEST_DRILLS;
  const user = await repo.currentUser();
  // The swing drills your last swing picked are marked and listed first.
  const picks = user ? await latestSwingPicks(user.id, await repo.getSwingSessions(user.id)) : [];
  const [billing, personalDrills] = user
    ? await Promise.all([repo.getBilling(user.id), repo.getPersonalDrills(user.id).catch(() => [])])
    : [null, []];

  return (
    <div className="space-y-5">
      <PageHero
        art="plain"
        size="sm"
        eyebrow={`30 tests · ${SWING_DRILLS.length} swing drills`}
        title={<>Practice<br />tests</>}
        description="Ten range, ten chipping and ten putting tests, plus drills for the swing itself. Choose one and record your result."
        topLeft={
          <ButtonLink href="/practice" variant="onHero" size="sm">
            Practice
          </ButtonLink>
        }
      />
      {billing ? <PersonalDrills plan={billing.plan} drills={personalDrills} /> : null}
      <DrillLibrary drills={drills} swingDrills={SWING_DRILLS} forYou={picks.map((pick) => pick.drill.id)} />
    </div>
  );
}

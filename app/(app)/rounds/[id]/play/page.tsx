import { notFound } from "next/navigation";
import type { Metadata } from "next";

import { HoleEntry } from "@/components/rounds/hole-entry";
import * as repo from "@/lib/db/repo";
import { knownYards } from "@/lib/golf/hole-entry";
import { CLUBS } from "@/types/golf";

export const metadata: Metadata = { title: "Record shots" };
export const dynamic = "force-dynamic";

export default async function PlayRoundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await repo.currentUser();
  if (!user) return null;

  const [round, shots, courses, profile] = await Promise.all([
    repo.getRound(user.id, id),
    repo.getShots(user.id, id),
    repo.getCourses(user.id),
    repo.getProfile(user.id),
  ]);
  if (!round) notFound();

  const course = courses.find((c) => c.id === round.course_id);
  const holes = knownYards(
    course?.holes ?? Array.from({ length: 18 }, (_, i) => ({ hole_number: i + 1, par: 4, yards: 0 })),
  );

  return (
    <div>
      <HoleEntry round={round} holes={holes} initialShots={shots} bag={profile?.bag?.length ? profile.bag : [...CLUBS]} />
    </div>
  );
}

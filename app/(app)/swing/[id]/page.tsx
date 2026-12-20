import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { SwingVideo } from "@/components/swing/swing-video";
import { SwingCoach } from "@/components/swing/swing-coach";
import { AnalysisProgress } from "@/components/swing/analysis-progress";
import { DeleteSwingButton } from "@/components/swing/delete-swing";
import { ButtonLink, PageHero } from "@/components/ui/primitives";
import { slowMotionOf } from "@/lib/golf/pose";
import { GPP_VERSION } from "@/lib/golfposepro/result";
import { swingResult } from "@/lib/swing/result";
import { reviewedSwingModel } from "@/lib/golf/swing-reference";
import { getProvider } from "@/lib/ai/provider";
import { savedSwingFeedback, swingFacts, swingFeedbackKey, swingFeedbackView, swingMoments } from "@/lib/ai/swing-feedback";
import { loadSwingComparison } from "@/lib/swing-comparison";
import { SwingReferenceEditor } from "@/components/swing/reference-editor";
import { SwingComparisonPanel } from "@/components/swing/swing-comparison";
import { ComparisonAdvice } from "@/components/swing/comparison-advice";
import { CLUB_LABELS } from "@/types/golf";
import * as repo from "@/lib/db/repo";
import { loadPlayerState } from "@/lib/player-state";
import { simpleView } from "@/lib/simple-view";
import { LocalDate } from "@/components/ui/local-date";

export const metadata: Metadata = { title: "Swing review" };
export const dynamic = "force-dynamic";
/** Room for the coach's feedback, which this page's action writes. */
export const maxDuration = 60;

export default async function SwingPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ reference?: string }>;
}) {
  const [{ id }, search] = await Promise.all([params, searchParams]);
  const user = await repo.currentUser();
  if (!user) return null;
  const [state, model] = await Promise.all([loadPlayerState(user.id), repo.getSwingModel(user.id, id)]);
  const session = state.swingSessions.find((s) => s.id === id);
  if (!session) notFound();
  const current = reviewedSwingModel(model, session);
  const editingReference = search.reference === "new";
  const requestedReference = !editingReference && search.reference && search.reference.length <= 80 ? search.reference : undefined;
  const context = current && !editingReference ? await loadSwingComparison(user.id, session, current, requestedReference) : null;
  const selected = context?.selected;
  // A swing read by anything older than the current GolfPosePro is read again by the player.
  const gpp = current?.golfPosePro?.version === GPP_VERSION ? current.golfPosePro : null;
  const result = gpp && !editingReference ? swingResult(current!) : null;
  // The coach's feedback, saved once written; without it the checks' result shows while it is written.
  // Its frames use the review's own timing; half a frame in, so a seek lands on that frame.
  const moments = gpp ? swingMoments(current!) : [];
  const provider = getProvider();
  const simple = simpleView(user, state.profile);
  const key = result && current ? swingFeedbackKey(swingFacts(current, session.club, simple), provider.model) : null;
  const saved = key ? savedSwingFeedback(current!.feedback, key) : null;
  const coach = saved ? swingFeedbackView(saved) : null;
  return <div className="space-y-5">
    <PageHero art="dusk" size="sm" className="mb-0" eyebrow={<>Swing review · <LocalDate iso={session.created_at} /></>}
      title={CLUB_LABELS[session.club]} action={editingReference && current ? <ButtonLink href="#swing-reference" variant="onHeroSolid" size="sm">Reference details</ButtonLink> : result ? <ButtonLink href="#swing-analysis" variant="onHeroSolid" size="sm">View result</ButtonLink> : undefined}
      topLeft={<ButtonLink href="/swing" variant="onHero" size="sm"><ArrowLeft className="h-3.5 w-3.5" /> Swings</ButtonLink>} />
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="mx-auto w-full max-w-lg"><SwingVideo id={id} videoUrl={session.video_url} clipStart={session.clip_start} clipEnd={session.clip_end}
        analysable model={model} /></div>
      {editingReference && current ? <SwingReferenceEditor sessionId={id} saved={current.reference} handedness={current.handedness} initiallyOpen /> : <AnalysisProgress id={id} hasResult={Boolean(result)}>
        {result ? <SwingCoach key={key} sessionId={id} result={result} moments={moments}
          halfFrame={0.5 / gpp!.fps} initial={coach} pending={!coach && Boolean(provider.model)} simple={simple} /> : <div className="rounded-2xl border border-border bg-surface p-5">
          <h2 className="text-[18px] font-semibold">Analyze your swing video</h2>
          <p className="mt-3 text-[13px] leading-relaxed text-fg-muted">We read every frame of your video, then give your swing a score out of 10, your main weakness and drills to fix it.</p>
          <p className="mt-3 text-[12px] leading-relaxed text-fg-muted">The review starts as soon as the video loads.</p>
        </div>}
      </AnalysisProgress>}
    </div>
    {current && context ? <SwingComparisonPanel
      user={{ id, videoUrl: session.video_url, slowMotion: slowMotionOf(current) }}
      reference={selected ? { id: selected.session.id, videoUrl: selected.session.video_url, slowMotion: slowMotionOf(selected.model) } : null}
      comparison={context.comparison} requested={requestedReference} message={context.message}
      advice={context.comparison ? <Suspense fallback={<p role="status" className="text-[12px] text-fg-muted">Writing advice from the comparison…</p>}>
        <ComparisonAdvice owner={user.id} comparison={context.comparison} club={session.club} sessionId={id} referenceId={selected?.session.id ?? null} /></Suspense> : null}
      options={context.references.map((ref) => ({ id: ref.session.id, label: `${ref.metadata.name} · ${CLUB_LABELS[ref.session.club]} · ${ref.session.camera_angle.replaceAll("_", " ")}` }))} /> : null}
    {current && !editingReference ? <SwingReferenceEditor sessionId={id} saved={current.reference} handedness={current.handedness} /> : null}
    <div className="flex justify-end pt-2"><DeleteSwingButton swingSessionId={id} /></div>
  </div>;
}

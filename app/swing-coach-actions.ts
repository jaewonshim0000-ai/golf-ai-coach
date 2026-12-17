"use server";

import { z } from "zod";
import * as repo from "@/lib/db/repo";
import { generateSwingFeedback, savedSwingFeedback, swingFacts, swingFeedbackKey, swingFeedbackView, type SwingFeedback, type SwingFeedbackView } from "@/lib/ai/swing-feedback";
import { getProvider } from "@/lib/ai/provider";
import { reviewedSwingModel } from "@/lib/golf/swing-reference";
import { simpleView } from "@/lib/simple-view";
import { GPP_VERSION } from "@/lib/golfposepro/result";

/** Up to six JPEG frames, base64 without a data: prefix. */
const imagesSchema = z.array(z.string().max(400_000).regex(/^\/9j\/[A-Za-z0-9+/]+=*$/)).max(6);

/** One request per swing at a time, even when the page mounts twice. */
const writing = new Map<string, Promise<SwingFeedback | null>>();

/**
 * The coach's feedback on a swing from the app's measurements and the six frames the browser
 * drew from the player's video. Written once and saved with the swing; null when it cannot be written.
 */
export async function getSwingFeedbackAction(sessionId: string, images: string[] = []): Promise<{ feedback: SwingFeedbackView; saved: boolean } | null> {
  const user = await repo.currentUser();
  const frames = imagesSchema.safeParse(images);
  if (!user || !z.string().min(1).max(80).safeParse(sessionId).success || !frames.success) return null;
  try {
    const [sessions, saved, profile] = await Promise.all([repo.getSwingSessions(user.id), repo.getSwingModel(user.id, sessionId), repo.getProfile(user.id)]);
    const session = sessions.find((item) => item.id === sessionId);
    const model = session ? reviewedSwingModel(saved, session) : null;
    if (!session || !saved || !model || model.golfPosePro?.version !== GPP_VERSION) return null;
    const provider = getProvider();
    const facts = swingFacts(model, session.club, simpleView(user, profile));
    const key = swingFeedbackKey(facts, provider.model);
    const existing = savedSwingFeedback(saved.feedback, key);
    if (existing) return { feedback: swingFeedbackView(existing), saved: true };
    const job = `${user.id}:${key}`;
    let pending = writing.get(job);
    if (!pending) {
      pending = generateSwingFeedback(facts, provider, frames.data).finally(() => writing.delete(job));
      writing.set(job, pending);
    }
    const feedback = await pending;
    if (!feedback) return null;
    // A failed save means a newer review won the race; this feedback belongs to stale tracks.
    const stored = await repo.saveSwingModel(user.id, sessionId, { ...saved, feedback: { key, data: feedback } }, {
      revision: saved.revision ?? null, videoUrl: session.video_url, clipStart: session.clip_start, clipEnd: session.clip_end,
    }, true).then(() => true, () => false);
    return { feedback: swingFeedbackView(feedback), saved: stored };
  } catch { return null; }
}

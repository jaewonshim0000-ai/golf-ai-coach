"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSwingFeedbackAction } from "@/app/swing-coach-actions";
import type { SwingFeedbackView, SwingMoment } from "@/lib/ai/swing-feedback";
import type { SwingResult } from "@/lib/swing/result";
import { SwingResultCard } from "./swing-result";

/** MediaPipe's pose connections, without the face. */
const BONES: [number, number][] = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [27, 29],
  [29, 31], [27, 31], [24, 26], [26, 28], [28, 30], [30, 32], [28, 32], [15, 17], [15, 19], [17, 19], [16, 18], [16, 20], [18, 20]];
const WIDTH = 480;

/**
 * The six moments drawn from the player's own video with the pose on them, as
 * base64 JPEGs for the coach. Null while drawing; empty when any frame cannot be
 * read (a storage host without CORS taints the canvas), so the coach never gets
 * frames out of order.
 */
function useMomentFrames(moments: SwingMoment[] | null, halfFrame: number) {
  const [frames, setFrames] = useState<string[] | null>(null);
  useEffect(() => {
    if (!moments) return;
    let live = true;
    (async () => {
      let player: HTMLVideoElement | null = null;
      for (let wait = 0; wait < 60 && live; wait++) {
        player = document.querySelector<HTMLVideoElement>("video[data-swing-player]");
        if (player?.currentSrc && player.readyState >= 1) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (!live) return;
      if (!player?.currentSrc || !moments.length) { setFrames([]); return; }
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      video.preload = "auto";
      if (player.crossOrigin !== null) video.crossOrigin = "anonymous";
      video.src = player.currentSrc;
      await new Promise((resolve) => { video.onloadeddata = resolve; video.onerror = resolve; setTimeout(resolve, 10000); });
      const drawn: string[] = [];
      try {
        for (const moment of moments) {
          await new Promise((resolve) => { video.onseeked = resolve; setTimeout(resolve, 3000); video.currentTime = moment.time + halfFrame; });
          const height = Math.round(WIDTH * video.videoHeight / video.videoWidth);
          const canvas = Object.assign(document.createElement("canvas"), { width: WIDTH, height });
          const context = canvas.getContext("2d")!;
          context.drawImage(video, 0, 0, WIDTH, height);
          const seen = (i: number) => moment.pose[i]![2] >= 0.5;
          context.lineWidth = 3;
          context.strokeStyle = "rgba(255,255,255,0.9)";
          for (const [a, b] of BONES) if (seen(a) && seen(b)) {
            context.beginPath();
            context.moveTo(moment.pose[a]![0] * WIDTH, moment.pose[a]![1] * height);
            context.lineTo(moment.pose[b]![0] * WIDTH, moment.pose[b]![1] * height);
            context.stroke();
          }
          moment.pose.forEach(([x, y], i) => {
            if (!seen(i) || (i > 0 && i < 11)) return;
            context.fillStyle = i % 2 ? "#ff7a1a" : "#22d3ee";
            context.beginPath();
            context.arc(x * WIDTH, y * height, 4, 0, Math.PI * 2);
            context.fill();
          });
          const url = canvas.toDataURL("image/jpeg", 0.8);
          drawn.push(url.slice(url.indexOf(",") + 1));
        }
      } catch { drawn.length = 0; }
      video.removeAttribute("src");
      if (live) setFrames(drawn.length === moments.length ? drawn : []);
    })();
    return () => { live = false; };
  }, [moments, halfFrame]);
  return frames;
}

/**
 * The swing result with the coach's feedback. Saved feedback shows at once;
 * otherwise the checks' result shows while the coach reads the measurements
 * and six frames of the video, and stays if the coach cannot answer.
 */
export function SwingCoach({ sessionId, result, change, moments, halfFrame, initial, pending }: {
  sessionId: string; result: SwingResult; change: number | null; moments: SwingMoment[]; halfFrame: number;
  initial: SwingFeedbackView | null; pending: boolean;
}) {
  const router = useRouter();
  const [coach, setCoach] = useState(initial);
  const [writing, setWriting] = useState(pending);
  const frames = useMomentFrames(pending ? moments : null, halfFrame);
  useEffect(() => {
    if (!pending || frames === null) return;
    let live = true;
    getSwingFeedbackAction(sessionId, frames)
      .then((response) => {
        if (!live || !response) return;
        setCoach(response.feedback);
        // The fix-session button follows the coach's first drill once the feedback is saved.
        if (response.saved) router.refresh();
      })
      .catch(() => undefined)
      .finally(() => { if (live) setWriting(false); });
    return () => { live = false; };
  }, [sessionId, pending, frames, router]);
  return <SwingResultCard result={result} change={change} coach={coach} writing={writing} />;
}

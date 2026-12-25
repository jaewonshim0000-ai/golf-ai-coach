import type { SwingSession } from "../../types/practice";
import type { SwingFocusId } from "../golf/swing-focus";
import { DRILLS_FOR, type SwingResult } from "./result";

export const BODY_PARTS = ["head", "posture", "hips", "tempo"] as const;
export type BodyPartId = (typeof BODY_PARTS)[number];

type CameraAngle = SwingSession["camera_angle"];

/** One spot on the Swing screen's golfer. */
export type BodyPart = {
  id: BodyPartId;
  status: "good" | "bad" | null;
  /** What to fix, or why there is nothing to say yet. */
  text: string;
  /** The library drill that trains it. */
  drillId: string | null;
};

/** The score's checks behind each part. Hips are watched for height from the front and for depth from behind. */
const CHECKS: Record<BodyPartId, SwingFocusId[]> = {
  head: ["head"],
  posture: ["posture"],
  hips: ["height", "hip_depth"],
  tempo: ["tempo"],
};

/** The camera side a part can only be read from. */
const SIDE: Partial<Record<BodyPartId, { angle: CameraAngle; film: string }>> = {
  head: { angle: "face_on", film: "Film from the front to check this." },
  posture: { angle: "down_the_line", film: "Film from behind to check this." },
};

/** The last scored swing as parts of the body, and the one to fix first. */
export function bodyMap(result: Pick<SwingResult, "weaknesses" | "measured">, angle: CameraAngle): { parts: BodyPart[]; first: BodyPartId | null } {
  const parts = BODY_PARTS.map((id): BodyPart => {
    const weakness = result.weaknesses.find((item) => CHECKS[id].includes(item.id as SwingFocusId));
    if (weakness) return { id, status: "bad", text: weakness.issue, drillId: DRILLS_FOR[weakness.id as SwingFocusId][0] ?? null };
    if (CHECKS[id].some((check) => result.measured.includes(check))) return { id, status: "good", text: "Looks good.", drillId: null };
    const side = SIDE[id];
    return { id, status: null, text: side && side.angle !== angle ? side.film : "Not clear in this video.", drillId: null };
  });
  // Weaknesses arrive worst first.
  const worst = result.weaknesses[0]?.id as SwingFocusId | undefined;
  return { parts, first: (worst && BODY_PARTS.find((id) => CHECKS[id].includes(worst))) || null };
}

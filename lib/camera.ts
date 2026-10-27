/** Fastest first. Phone slow motion is 120 or 240 fps; most browsers stop at 60. */
const FLOORS = [240, 120, 60];

/**
 * The rear camera at the highest frame rate the browser will give. Each rate is
 * a required floor, because an ideal rate alone can lose to the preferred size:
 * 720p at 30 fps scores closer than 480p at 60. Frame rate matters more than
 * pixels, since the body model reads a small image anyway.
 */
export async function openFastestCamera(
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream> = (constraints) => navigator.mediaDevices.getUserMedia(constraints),
): Promise<MediaStream> {
  for (const min of FLOORS) {
    try {
      return await getUserMedia({ audio: false, video: { facingMode: { exact: "environment" }, frameRate: { min, ideal: 240 }, height: { ideal: 720 } } });
    } catch (cause) {
      // A declined camera stays declined; anything else may just be this rate.
      if ((cause as { name?: string } | null)?.name === "NotAllowedError") throw cause;
    }
  }
  // No rear camera reaches 60 fps (or none faces "environment", like a laptop): take the fastest it has.
  return getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, frameRate: { ideal: 240 }, height: { ideal: 720 } } });
}

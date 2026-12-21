import { comparisonAdvice } from "@/lib/ai/readouts";
import type { SwingComparison } from "@/lib/golf/swing-comparison";

import { ComparisonAdviceCard } from "./comparison-advice-card";

/** Server-rendered and streamed, so the videos never wait for Claude. The phone app uses comparison-advice.app.tsx. */
export async function ComparisonAdvice({ owner, comparison, club }: {
  owner: string;
  comparison: SwingComparison;
  club: string;
  sessionId: string;
  referenceId: string | null;
}) {
  return <ComparisonAdviceCard advice={await comparisonAdvice(owner, comparison, club)} name={comparison.referenceName} />;
}

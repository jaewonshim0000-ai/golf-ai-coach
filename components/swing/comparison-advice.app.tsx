"use client";

import { comparisonAdviceAction } from "@/app/read-actions";
import { useServerValue } from "@/lib/app-bundle/use-server-value";
import type { SwingComparison } from "@/lib/golf/swing-comparison";

import { ComparisonAdviceCard } from "./comparison-advice-card";

/** The phone app's comparison-advice.tsx: the server compares the saved swings again and writes the advice. */
export function ComparisonAdvice({ sessionId, referenceId }: {
  owner: string;
  comparison: SwingComparison;
  club: string;
  sessionId: string;
  referenceId: string | null;
}) {
  const result = useServerValue(() => comparisonAdviceAction(sessionId, referenceId), `${sessionId}:${referenceId}`);
  if (result === undefined) return <p role="status" className="text-[12px] text-fg-muted">Writing advice from the comparison…</p>;
  return result ? <ComparisonAdviceCard advice={result.advice} name={result.name} /> : null;
}

import type { ZodType, ZodTypeDef } from "zod";

import { currentUser } from "../db/repo";
import { reportError } from "../report-error";

/**
 * AI provider abstraction.
 *
 * Every AI call declares a Zod schema and a deterministic fallback. If no model
 * is configured, or the model returns something that fails validation, the
 * fallback runs instead. The app therefore always produces coaching, and that
 * coaching is always the shape the UI expects.
 *
 * The fallback is NOT a fake: it is computed from the same real signals that
 * are sent to the model. It just reasons with rules instead of a language model.
 */

export type AISource = "ai" | "rules";

export type AIResult<T> = {
  data: T;
  source: AISource;
  model: string | null;
  /** Set when the model was tried and we fell back, so the UI can be honest. */
  note?: string;
};

export type GenerateRequest<T> = {
  /** Short identifier used in logs. */
  name: string;
  system: string;
  prompt: string;
  // Input is left unconstrained so schemas using .default() still infer T
  // from their OUTPUT type rather than their (optional) input type.
  schema: ZodType<T, ZodTypeDef, unknown>;
  fallback: () => T;
  maxTokens?: number;
  /** How long to wait before showing the fallback; 20 s when omitted. */
  timeoutMs?: number;
  /** Base64 JPEG frames, sent before the prompt so the model reads them first. */
  images?: string[];
  /** Thinking depth; lower answers sooner. The model's default when omitted. */
  effort?: "low" | "medium" | "high";
  /** A different model for this one call; the provider's own when omitted. */
  model?: string;
  /**
   * Let the API retry a refused request on a suitable fallback model
   * (server-side-fallback beta). For models that support it, such as Opus 5.5.
   */
  fallbacks?: boolean;
};

export interface AIProvider {
  readonly id: string;
  readonly model: string | null;
  generate<T>(request: GenerateRequest<T>): Promise<AIResult<T>>;
}

export const COACH_SYSTEM_PROMPT = `You are a golf coach reasoning over a single player's real performance data.

Rules you must follow:
- Every number you state must come from the data you were given. Never invent a statistic, a shot, a drill, or a trend.
- Distinguish clearly between observed, likely, possible and uncertain. Use phrases like "likely contributing to", "consistent with", "may explain", "possible relationship" rather than asserting causation.
- Respect sample size. If a segment is marked as an insufficient sample, call it an early signal and say more data is needed. Never call it a confirmed weakness.
- Speak like a coach talking to a player: direct, specific, honest, encouraging without fluff. Not "statistically suboptimal outcome" but "you're giving away shots from 150 to 175".
- Prioritize. Name one primary development area, at most two secondary ones. Never produce a list of fifteen faults.
- Be brief. Players read this on a phone: short plain sentences, one idea each, no preamble, nothing said twice.
- Reply with JSON only. No markdown fences, no commentary before or after.`;

/** Deterministic provider. Used when no API key is configured. */
export class RulesProvider implements AIProvider {
  readonly id = "rules";
  readonly model = null;

  async generate<T>(request: GenerateRequest<T>): Promise<AIResult<T>> {
    return { data: request.fallback(), source: "rules", model: null };
  }
}

/**
 * Whether the signed-in player said yes to sending their data to the model.
 * App Review 5.1.2(i) needs that permission before personal data reaches a
 * third-party AI; the app asks once (components/ai-consent.tsx) and Profile
 * can change it. No answer, or no player, is a no.
 */
export async function aiAllowed(): Promise<boolean> {
  return (await currentUser().catch(() => null))?.aiConsent === true;
}

export const AI_OFF_NOTE = "AI coaching is off, so this comes from rules. Turn it on in Profile.";
export const AI_DOWN_NOTE = "The AI coach isn't available right now, so this comes from rules.";

export class AnthropicProvider implements AIProvider {
  readonly id = "anthropic";
  readonly model: string;

  constructor(
    private readonly apiKey: string,
    model = process.env.AI_MODEL || "claude-sonnet-5-5",
  ) {
    this.model = model;
  }

  async generate<T>(request: GenerateRequest<T>): Promise<AIResult<T>> {
    if (!(await aiAllowed())) return { data: request.fallback(), source: "rules", model: null, note: AI_OFF_NOTE };
    try {
      const { default: Anthropic } = await import("@anthropic-ai/sdk");
      const client = new Anthropic({ apiKey: this.apiKey });

      const model = request.model ?? this.model;
      const message = await client.messages.create({
        model,
        max_tokens: request.maxTokens ?? 2000,
        // SDK 0.68 predates `output_config` and `fallbacks`; the API accepts them.
        ...(request.effort ? { output_config: { effort: request.effort } } as object : {}),
        ...(request.fallbacks ? { fallbacks: "default" } as object : {}),
        system: request.system,
        messages: [
          {
            role: "user",
            content: [
              ...(request.images ?? []).map((data, index) => [
                {
                  type: "text" as const,
                  text: `Frame ${index + 1} of ${request.images!.length}:`,
                },
                {
                  type: "image" as const,
                  source: { type: "base64" as const, media_type: "image/jpeg" as const, data },
                },
              ]).flat(),
              { type: "text" as const, text: request.prompt },
            ],
          },
        ],
      }, {
        ...requestOptions(request),
        ...(request.fallbacks ? { headers: { "anthropic-beta": "server-side-fallback-2026-07-01" } } : {}),
      });

      // A refusal has no usable text; it falls back like any failure.
      if ((message.stop_reason as string) === "refusal") {
        reportError(new Error(`AI refused ${request.name}`));
        return { data: request.fallback(), source: "rules", model, note: AI_DOWN_NOTE };
      }
      const text = message.content
        .map((block) => (block.type === "text" ? block.text : ""))
        .join("");
      const parsed = request.schema.safeParse(parseJson(text));
      if (parsed.success) {
        return { data: parsed.data, source: "ai", model };
      }
      reportError(new Error(`AI output failed validation for ${request.name}: ${parsed.error.issues.slice(0, 3).map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ")}`));
      return { data: request.fallback(), source: "rules", model, note: AI_DOWN_NOTE };
    } catch (error) {
      // Also where a spending limit lands; players see a plain note, the log keeps the details.
      reportError(error);
      return { data: request.fallback(), source: "rules", model: request.model ?? this.model, note: AI_DOWN_NOTE };
    }
  }
}

/**
 * Every call has a fallback, so none waits long for the model. Without this the
 * SDK waits up to 10 minutes and retries twice, which held Ask Coach and the
 * round and practice read-outs on a spinner whenever the API was slow.
 */
export function requestOptions(request: { timeoutMs?: number }) {
  return { timeout: request.timeoutMs ?? 20_000, maxRetries: 0 };
}

/** Tolerates a stray fence or trailing prose without a parsing library. */
function parseJson(raw: string): unknown {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(trimmed.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

let cached: AIProvider | null = null;

export function getProvider(): AIProvider {
  if (cached) return cached;
  const key = process.env.ANTHROPIC_API_KEY;
  cached = key ? new AnthropicProvider(key) : new RulesProvider();
  return cached;
}

/** Test seam. */
export function setProvider(provider: AIProvider | null): void {
  cached = provider;
}

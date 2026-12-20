/**
 * The phone app's lib/ai/provider (swapped in by the app build): screens only
 * read which model writes the coaching, to find what the server already
 * saved. Every model call goes through a server action instead.
 */
import type { AIProvider } from "./provider";

export * from "./provider";

const appProvider: AIProvider = {
  id: "anthropic",
  model: process.env.NEXT_PUBLIC_AI_MODEL || "claude-sonnet-5-5",
  generate: () => Promise.reject(new Error("The phone app asks the server for coaching.")),
};

export function getProvider(): AIProvider {
  return appProvider;
}

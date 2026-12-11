import "server-only";
import Anthropic from "@anthropic-ai/sdk";

export const AI_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

let client: Anthropic | null = null;

export function aiEnabled() {
  return !!process.env.ANTHROPIC_API_KEY;
}

export function getAI() {
  if (!aiEnabled()) return null;
  client ??= new Anthropic();
  return client;
}

export class AIUnavailableError extends Error {
  constructor() {
    super("AI features are not configured. Add ANTHROPIC_API_KEY to the server environment.");
  }
}

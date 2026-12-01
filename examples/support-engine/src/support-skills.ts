import { fileURLToPath } from "node:url";

import { loadMcpSkills, type McpSkills } from "@invokta/mcp";

/**
 * The agent skills published next to the engine's tools (ADR 0057). The
 * folder sits beside `dist/`, so the built entrypoints read it in place.
 */
export const supportSkillsDirectory = fileURLToPath(
  new URL("../skills/", import.meta.url),
);

export function loadSupportSkills(): Promise<McpSkills> {
  // Strict loading fails startup on a malformed skill instead of skipping it.
  return loadMcpSkills(supportSkillsDirectory, { strict: true });
}

import { nodeSkillFiles } from "@modelcontextprotocol/server/ext/skills/node";

import {
  loadSkillCatalog,
  type McpSkills,
  type McpSkillsOptions,
} from "./skills.js";

/**
 * Loads every skill under `directory`, a folder of skill folders that each
 * hold a `SKILL.md`. Only metadata is kept in memory: every file read goes
 * back to the folder and is checked against the published size and digest.
 * A symlink or other special file skips the skill that contains it.
 */
export function loadMcpSkills(
  directory: string,
  options?: McpSkillsOptions,
): Promise<McpSkills> {
  if (typeof directory !== "string" || directory === "") {
    return Promise.reject(
      new TypeError("The skills directory must be a non-empty string."),
    );
  }
  return loadSkillCatalog(nodeSkillFiles(directory), options);
}

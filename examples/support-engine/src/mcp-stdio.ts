import { pathToFileURL } from "node:url";

import { serveMcpStdio } from "@invokta/mcp";

import { engine } from "./engine.js";
import { localPrincipal } from "./local-principal.js";
import { loadSupportSkills } from "./support-skills.js";

export async function main(): Promise<void> {
  await serveMcpStdio(engine, {
    principal: localPrincipal,
    skills: await loadSupportSkills(),
  });
}

const entrypoint = process.argv[1];
if (
  entrypoint !== undefined &&
  import.meta.url === pathToFileURL(entrypoint).href
) {
  await main().catch(() => {
    process.stderr.write("Support engine MCP stdio adapter failed.\n");
    process.exitCode = 1;
  });
}

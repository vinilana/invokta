import { pathToFileURL } from "node:url";

import { type McpHttpServerHandle, serveMcpHttp } from "@invokta/mcp";

import { createDevelopmentBearerAuthenticator } from "./bearer-authentication.js";
import { engine } from "./engine.js";
import { loadSupportSkills } from "./support-skills.js";

export interface SupportMcpHttpOptions {
  readonly expectedBearerToken: string;
  readonly host?: string;
  readonly port?: number;
}

export async function startSupportMcpHttp(
  options: SupportMcpHttpOptions,
): Promise<McpHttpServerHandle> {
  return serveMcpHttp(engine, {
    skills: await loadSupportSkills(),
    ...(options.host === undefined ? {} : { host: options.host }),
    ...(options.port === undefined ? {} : { port: options.port }),
    auth: {
      mode: "required",
      authenticate: createDevelopmentBearerAuthenticator(
        options.expectedBearerToken,
      ),
    },
  });
}

export async function main(): Promise<McpHttpServerHandle> {
  const expectedBearerToken = process.env.SUPPORT_ENGINE_BEARER_TOKEN;
  if (expectedBearerToken === undefined || expectedBearerToken === "") {
    throw new Error("SUPPORT_ENGINE_BEARER_TOKEN is required.");
  }
  const configuredPort = process.env.PORT;
  const port = configuredPort === undefined ? 3000 : Number(configuredPort);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new Error("PORT must be an integer between 0 and 65535.");
  }
  return startSupportMcpHttp({ expectedBearerToken, port });
}

const entrypoint = process.argv[1];
if (
  entrypoint !== undefined &&
  import.meta.url === pathToFileURL(entrypoint).href
) {
  await main()
    .then((server) => {
      const address = server.address();
      process.stderr.write(
        `Support engine MCP HTTP adapter listening on host ${address.host}, port ${address.port}\n`,
      );
    })
    .catch(() => {
      process.stderr.write(
        "Support engine MCP HTTP adapter failed to start.\n",
      );
      process.exitCode = 1;
    });
}

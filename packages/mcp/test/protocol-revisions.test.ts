import { fileURLToPath } from "node:url";

import { createEngine, defineCapability } from "@invokta/core";
import {
  Client,
  type Progress,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import { createMcpHttpHandler } from "../src/web.js";

const MODERN_REVISION = "2026-07-28";
const LEGACY_REVISION = "2025-11-25";
const ORIGIN = "http://127.0.0.1:3000";
const stdioFixturePath = fileURLToPath(
  new URL("./fixtures/stdio-server.mjs", import.meta.url),
);

const openClients: Client[] = [];

afterEach(async () => {
  await Promise.all(openClients.splice(0).map((client) => client.close()));
});

function createRevisionEngine() {
  return createEngine({
    name: "revision-engine",
    version: "0.1.0",
    capabilities: {
      "support.echo": defineCapability({
        description: "Echoes its input with the execution source.",
        input: z.object({ value: z.string() }),
        output: z.object({ value: z.string(), source: z.string() }),
        access: "public",
        async run({ input, context }) {
          context.reportProgress({ progress: 1, total: 1, message: "Done." });
          return { value: input.value, source: context.source };
        },
      }),
    },
  });
}

function httpClient(mode: "legacy" | { pin: string }) {
  const handler = createMcpHttpHandler(createRevisionEngine(), {
    auth: { mode: "required", authenticate: () => ({ id: "user:revision" }) },
  });
  const transport = new StreamableHTTPClientTransport(
    new URL(`${ORIGIN}/mcp`),
    {
      fetch: (input, init) => handler(new Request(input, init)),
      requestInit: { headers: { authorization: "Bearer revision" } },
    },
  );
  const client = new Client(
    { name: "revision-test", version: "0.0.0-test" },
    { capabilities: {}, versionNegotiation: { mode } },
  );
  openClients.push(client);
  return { client, transport };
}

describe("MCP protocol revisions over Streamable HTTP", () => {
  it("serves a 2026-07-28 client through engine.invoke", async () => {
    const { client, transport } = httpClient({ pin: MODERN_REVISION });
    await client.connect(transport);

    expect(client.getProtocolEra()).toBe("modern");
    expect(client.getNegotiatedProtocolVersion()).toBe(MODERN_REVISION);
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(["support_echo"]);
    const progress: Progress[] = [];
    const result = await client.callTool(
      { name: "support_echo", arguments: { value: "modern" } },
      { onprogress: (update) => void progress.push(update) },
    );

    expect(result).toMatchObject({
      structuredContent: { value: "modern", source: "mcp-http" },
    });
    expect(progress).toEqual([{ progress: 1, total: 1, message: "Done." }]);
  });

  it("keeps serving a 2025-11-25 client from the same handler", async () => {
    const { client, transport } = httpClient("legacy");
    await client.connect(transport);

    expect(client.getProtocolEra()).toBe("legacy");
    expect(client.getNegotiatedProtocolVersion()).toBe(LEGACY_REVISION);
    const result = await client.callTool({
      name: "support_echo",
      arguments: { value: "legacy" },
    });

    expect(result).toMatchObject({
      structuredContent: { value: "legacy", source: "mcp-http" },
    });
  });

  it.each([0, ""])(
    "answers a 2026-07-28 request with the falsy ID %j unchanged",
    async (id) => {
      const handler = createMcpHttpHandler(createRevisionEngine(), {
        auth: {
          mode: "required",
          authenticate: () => ({ id: "user:revision" }),
        },
      });
      const response = await handler(
        new Request(`${ORIGIN}/mcp`, {
          method: "POST",
          headers: {
            accept: "application/json, text/event-stream",
            authorization: "Bearer revision",
            "content-type": "application/json",
            "mcp-method": "tools/list",
            "mcp-protocol-version": MODERN_REVISION,
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id,
            method: "tools/list",
            params: {
              _meta: {
                "io.modelcontextprotocol/protocolVersion": MODERN_REVISION,
                "io.modelcontextprotocol/clientInfo": {
                  name: "revision-test",
                  version: "0.0.0-test",
                },
                "io.modelcontextprotocol/clientCapabilities": {},
              },
            },
          }),
        }),
      );

      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        jsonrpc: "2.0",
        id,
        result: { tools: [expect.objectContaining({ name: "support_echo" })] },
      });
    },
  );
});

describe("MCP protocol revisions over stdio", () => {
  function stdioClient(mode: "legacy" | { pin: string }) {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [stdioFixturePath],
      stderr: "pipe",
    });
    const client = new Client(
      { name: "revision-stdio-test", version: "0.0.0-test" },
      { capabilities: {}, versionNegotiation: { mode } },
    );
    openClients.push(client);
    return { client, transport };
  }

  it.each([
    [{ pin: MODERN_REVISION }, "modern", MODERN_REVISION],
    ["legacy" as const, "legacy", LEGACY_REVISION],
  ])(
    "pins the connection to the negotiated revision (%j)",
    async (mode, era, version) => {
      const { client, transport } = stdioClient(mode);
      await client.connect(transport);

      expect(client.getProtocolEra()).toBe(era);
      expect(client.getNegotiatedProtocolVersion()).toBe(version);
      const result = await client.callTool({
        name: "example_inspect-context",
        arguments: { value: era },
      });

      expect(result).toMatchObject({
        structuredContent: { value: era, source: "mcp-stdio", anonymous: true },
      });
    },
  );
});

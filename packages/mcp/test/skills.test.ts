import { mkdtemp, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { createEngine, defineCapability } from "@invokta/core";
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client";
import { SkillsClient } from "@modelcontextprotocol/client/ext/skills";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

import {
  createMcpSkills,
  loadMcpSkills,
  type McpSkills,
  McpSkillsError,
  type McpSkillWarning,
} from "../src/index.js";
import { createMcpHttpHandler } from "../src/web.js";

const MODERN_REVISION = "2026-07-28";
const ORIGIN = "http://127.0.0.1:3000";
const SKILL_MD = `---
name: refund-policy
description: Decide whether an order qualifies for a refund.
---

# Refund policy

Read references/limits.md before calling orders_refund.
`;
const LIMITS_MD = "Orders older than 30 days are not refunded.\n";
const skillsDirectory = fileURLToPath(
  new URL("./fixtures/skills/", import.meta.url),
);
const stdioFixturePath = fileURLToPath(
  new URL("./fixtures/stdio-skills-server.mjs", import.meta.url),
);

const openClients: Client[] = [];
const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(openClients.splice(0).map((client) => client.close()));
  await Promise.all(
    temporaryDirectories
      .splice(0)
      .map((directory) => rm(directory, { recursive: true, force: true })),
  );
});

function createSkillsEngine() {
  return createEngine({
    name: "skills-engine",
    version: "0.1.0",
    capabilities: {
      "orders.refund": defineCapability({
        description: "Refunds an order.",
        input: z.object({ orderId: z.string() }),
        output: z.object({ refunded: z.boolean() }),
        access: "authenticated",
        async run() {
          return { refunded: true };
        },
      }),
    },
  });
}

function inlineSkills(): Promise<McpSkills> {
  return createMcpSkills({
    "refund-policy/SKILL.md": SKILL_MD,
    "refund-policy/references/limits.md": LIMITS_MD,
  });
}

function httpClient(
  skills: McpSkills | undefined,
  mode: "legacy" | { pin: string },
) {
  const handler = createMcpHttpHandler(createSkillsEngine(), {
    auth: {
      mode: "required",
      authenticate: ({ headers }) =>
        headers.get("authorization") === "Bearer skills"
          ? { id: "user:skills" }
          : null,
    },
    ...(skills === undefined ? {} : { skills }),
  });
  const transport = new StreamableHTTPClientTransport(
    new URL(`${ORIGIN}/mcp`),
    {
      fetch: (input, init) => handler(new Request(input, init)),
      requestInit: { headers: { authorization: "Bearer skills" } },
    },
  );
  const client = new Client(
    { name: "skills-test", version: "0.0.0-test" },
    { capabilities: {}, versionNegotiation: { mode } },
  );
  openClients.push(client);
  return { client, transport, handler };
}

describe("skill catalogs", () => {
  it("summarizes the published skills without exposing SDK objects", async () => {
    const skills = await inlineSkills();

    expect(skills.skills).toEqual([
      {
        uri: "skill://refund-policy/SKILL.md",
        name: "refund-policy",
        description: "Decide whether an order qualifies for a refund.",
        fileCount: 2,
      },
    ]);
    expect(Object.isFrozen(skills)).toBe(true);
    expect(Object.isFrozen(skills.skills[0])).toBe(true);
  });

  it("skips an invalid skill with a warning, or fails under strict", async () => {
    const warnings: McpSkillWarning[] = [];
    const files = {
      "refund-policy/SKILL.md": SKILL_MD,
      "broken/SKILL.md": "no frontmatter",
    };

    const skills = await createMcpSkills(files, {
      onWarning: (warning) => void warnings.push(warning),
    });
    expect(skills.skills.map((skill) => skill.name)).toEqual(["refund-policy"]);
    expect(warnings).toEqual([
      expect.objectContaining({ path: "broken/SKILL.md" }),
    ]);

    const failure = await createMcpSkills(files, { strict: true }).catch(
      (error: unknown) => error,
    );
    expect(failure).toBeInstanceOf(McpSkillsError);
    expect((failure as McpSkillsError).problems).toEqual([
      expect.objectContaining({ path: "broken/SKILL.md" }),
    ]);
  });

  it("serves skills under an organisational prefix", async () => {
    const skills = await createMcpSkills(
      { "refund-policy/SKILL.md": SKILL_MD },
      { prefix: "acme" },
    );

    expect(skills.skills[0]?.uri).toBe("skill://acme/refund-policy/SKILL.md");
  });

  it("keeps a throwing warning observer from changing the catalog", async () => {
    const skills = await createMcpSkills(
      { "refund-policy/SKILL.md": SKILL_MD, "broken/SKILL.md": "x" },
      {
        onWarning: () => {
          throw new Error("observer failure");
        },
      },
    );

    expect(skills.skills).toHaveLength(1);
  });

  it.each([
    [null, "skill files must be a record"],
    [{ "a/SKILL.md": 1 }, "must be a string or a Uint8Array"],
  ])("rejects invalid files %j", async (files, message) => {
    await expect(createMcpSkills(files as never)).rejects.toThrow(message);
  });

  it.each([
    [{ prefix: "Acme" }, "skills prefix"],
    [{ prefix: "a//b" }, "skills prefix"],
    [{ strict: "yes" }, "skills strict"],
    [{ onWarning: "log" }, "skills onWarning"],
    ["strict", "skills options"],
  ])("rejects invalid options %j", async (options, message) => {
    await expect(
      createMcpSkills({ "refund-policy/SKILL.md": SKILL_MD }, options as never),
    ).rejects.toThrow(message);
  });

  it("rejects a skills option that is not a loaded catalog", async () => {
    const forged = { skills: [] } as unknown as McpSkills;

    expect(() =>
      createMcpHttpHandler(createSkillsEngine(), {
        auth: { mode: "dangerously-disabled-for-development" },
        skills: forged,
      }),
    ).toThrow(TypeError);
  });

  it("loads a folder of skills on Node.js", async () => {
    const skills = await loadMcpSkills(skillsDirectory, { strict: true });

    expect(skills.skills.map((skill) => skill.uri)).toEqual([
      "skill://refund-policy/SKILL.md",
      "skill://shipping-delays/SKILL.md",
    ]);
    await expect(loadMcpSkills("")).rejects.toThrow(TypeError);
  });

  it("skips a skill that contains a symlink", async () => {
    const root = await mkdtemp(join(tmpdir(), "invokta-skills-"));
    temporaryDirectories.push(root);
    await mkdir(join(root, "refund-policy"));
    await writeFile(join(root, "refund-policy", "SKILL.md"), SKILL_MD);
    await symlink("/etc/hostname", join(root, "refund-policy", "secret.txt"));
    const warnings: McpSkillWarning[] = [];

    const skills = await loadMcpSkills(root, {
      onWarning: (warning) => void warnings.push(warning),
    });

    expect(skills.skills).toEqual([]);
    expect(warnings).not.toEqual([]);
    await expect(loadMcpSkills(root, { strict: true })).rejects.toBeInstanceOf(
      McpSkillsError,
    );
  });
});

describe("skills over Streamable HTTP", () => {
  it("lists, gets, and reads verified skills on 2026-07-28", async () => {
    const { client, transport } = httpClient(await inlineSkills(), {
      pin: MODERN_REVISION,
    });
    await client.connect(transport);
    const skills = new SkillsClient(client);

    expect(skills.supported).toBe(true);
    expect(skills.directoryRead).toBe(true);
    const listing = await skills.list();
    expect(listing.skills.map((skill) => skill.uri)).toEqual([
      "skill://refund-policy/SKILL.md",
    ]);
    const entry = listing.skills[0];
    if (entry === undefined) throw new Error("The skill was not listed.");

    const manifest = await skills.read(entry);
    expect(manifest).toMatchObject({ verified: true });
    expect(manifest.body).toContain("# Refund policy");
    const limits = await skills.read(entry, "references/limits.md");
    expect(limits.text).toBe(LIMITS_MD);
    const directory = await skills.readDirectory("skill://refund-policy");
    expect(directory.resources.map((resource) => resource.uri)).toEqual(
      expect.arrayContaining([
        "skill://refund-policy/SKILL.md",
        "skill://refund-policy/references",
      ]),
    );
    const { skill } = await skills.get("skill://refund-policy/SKILL.md");
    expect(skill.frontmatter).toMatchObject({ name: "refund-policy" });
    await expect(skills.get("skill://unknown/SKILL.md")).rejects.toMatchObject({
      code: -32602,
    });

    // Tools are unchanged next to the skills.
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(["orders_refund"]);
  });

  it("declares a fixed catalog so clients do not wait on list changes", async () => {
    const handler = createMcpHttpHandler(createSkillsEngine(), {
      auth: { mode: "dangerously-disabled-for-development" },
      skills: await inlineSkills(),
    });
    const transport = new StreamableHTTPClientTransport(
      new URL(`${ORIGIN}/mcp`),
      { fetch: (input, init) => handler(new Request(input, init)) },
    );
    const client = new Client(
      { name: "skills-listen-test", version: "0.0.0-test" },
      {
        capabilities: {},
        versionNegotiation: { mode: { pin: MODERN_REVISION } },
        listChanged: { resources: { onChanged: () => undefined } },
      },
    );
    openClients.push(client);

    await client.connect(transport, { timeout: 2_000 });

    expect(client.getServerCapabilities()?.resources).toMatchObject({
      listChanged: false,
    });
    // An explicit subscription is acknowledged at once instead of being
    // buffered until the stream ends.
    const subscription = await client.listen(
      { resourcesListChanged: true },
      { timeout: 2_000 },
    );
    await subscription.close();
  });

  it("reads skill files as resources for a 2025-11-25 client", async () => {
    const { client, transport } = httpClient(await inlineSkills(), "legacy");
    await client.connect(transport);

    const resource = await client.readResource({
      uri: "skill://refund-policy/references/limits.md",
    });

    expect(resource.contents).toEqual([
      expect.objectContaining({
        uri: "skill://refund-policy/references/limits.md",
        text: LIMITS_MD,
      }),
    ]);
  });

  it("declares nothing when no skills are configured", async () => {
    const { client, transport } = httpClient(undefined, {
      pin: MODERN_REVISION,
    });
    await client.connect(transport);
    const skills = new SkillsClient(client);

    expect(skills.supported).toBe(false);
    expect((await skills.list()).skills).toEqual([]);
  });

  it("keeps skills behind the configured authentication", async () => {
    const { handler } = httpClient(await inlineSkills(), {
      pin: MODERN_REVISION,
    });

    const response = await handler(
      new Request(`${ORIGIN}/mcp`, {
        method: "POST",
        headers: {
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
          "mcp-method": "skills/list",
          "mcp-protocol-version": MODERN_REVISION,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "skills/list" }),
      }),
    );

    expect(response.status).toBe(401);
  });
});

describe("skills over stdio", () => {
  it("serves a folder of skills to a 2026-07-28 client", async () => {
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [stdioFixturePath],
      stderr: "pipe",
    });
    const client = new Client(
      { name: "skills-stdio-test", version: "0.0.0-test" },
      {
        capabilities: {},
        versionNegotiation: { mode: { pin: MODERN_REVISION } },
      },
    );
    openClients.push(client);
    await client.connect(transport);
    const skills = new SkillsClient(client);

    const listing = await skills.list();
    expect(listing.skills.map((skill) => skill.uri)).toEqual([
      "skill://refund-policy/SKILL.md",
      "skill://shipping-delays/SKILL.md",
    ]);
    const entry = listing.skills[0];
    if (entry === undefined) throw new Error("The skill was not listed.");
    const limits = await skills.read(entry, "references/limits.md");
    expect(limits).toMatchObject({ verified: true });
    expect(limits.text).toContain("Orders older than 30 days");
  });
});

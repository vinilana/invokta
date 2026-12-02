# ADR 0057: Skills over MCP

- Status: Accepted
- Date: 2026-12-01

## Context

An agent skill is a folder with a `SKILL.md` (YAML frontmatter with a `name`
and a `description`, then Markdown instructions) and optional supporting files.
Clients load a skill's description up front and read the rest only when the
task calls for it. The MCP skills extension, `io.modelcontextprotocol/skills`
(SEP-2640), lets a server publish skills next to its tools: each file is a
`skill://` resource, `skills/list` and `skills/get` return entries with the
size and SHA-256 digest of every file, and `resources/directory/read` lists a
skill's folders. The extension is defined against revision `2026-07-28`, which
`@invokta/mcp` serves since ADR 0056.

Tools say what an engine can do; skills say how and when to use them. An
engine author who ships a refund capability also knows the policy for when to
call it. Today that knowledge lives in tool descriptions, which every client
loads in full on every conversation.

## Decision

`serveMcpStdio`, `serveMcpHttp`, and `createMcpHttpHandler` accept an optional
`skills` catalog, served with the official SDK's skills extension
(`@modelcontextprotocol/server/ext/skills`, pinned with the SDK by ADR 0056).

- **Catalogs.** `createMcpSkills(files, options?)` builds a catalog from an
  in-memory record of `/`-separated paths to text or bytes, and is exported
  by both entry points. `loadMcpSkills(directory, options?)` reads a folder of
  skill folders and is exported only by the Node.js entry point. Both resolve
  to an immutable `McpSkills` handle whose `skills` lists each published
  skill's URI, name, description, and file count. The SDK catalog stays
  private: an adapter accepts only a handle created by these functions, and
  any other value is a `TypeError` at construction.
- **Rules.** The SDK enforces the specification: each skill is a folder with a
  `SKILL.md` whose frontmatter `name` equals the folder name, within 512 files
  and 16 MiB. A skill that breaks a rule is skipped and reported to
  `onWarning`, which defaults to discarding the warning so stdio keeps its
  streams clean; with `strict: true` the load rejects with `McpSkillsError`
  carrying every problem. A folder catalog skips a skill that contains a
  symlink or another special file, and keeps only metadata in memory: every
  read goes back to storage and is checked against the published size and
  digest. `prefix` serves the catalog under `skill://<prefix>/`.
- **Serving.** The adapter builds its protocol server through the SDK's
  `McpServer` wrapper but keeps the tool handlers on the low-level `Server`,
  so capability Standard JSON Schemas remain authoritative (ADR 0006,
  ADR 0056). When `skills` is set, the extension registers the `skill://`
  resource template, `skills/list`, `skills/get`, and
  `resources/directory/read`, and declares the extension capability with
  `directoryRead`. Without `skills`, nothing changes on the wire.
- **Revisions.** The skills methods answer on both revisions, and the extension
  is declared for `2026-07-28` clients. A `2025-11-25` client that does not
  know the extension still finds every `SKILL.md` with `resources/list` and
  reads any file with `resources/read`. The resource list is declared fixed
  (`listChanged: false`), so no client opens a `subscriptions/listen` stream
  waiting for catalog changes.
- **Access.** Skills are static documents published with the engine. Over
  HTTP they sit behind the same boundary checks and authentication as tools.
  `visibility` (ADR 0052) filters tools only: every authenticated caller of an
  endpoint lists and reads the same skills, so a skill must not contain
  anything its callers may not see.
- **Portability.** The skills module imports no Node.js built-in module, so
  `@invokta/mcp/web` serves skills under the `workerd` condition, which the
  portability test exercises.

## Consequences

- An engine can ship its tools and the instructions for using them as one MCP
  server, and clients load those instructions only when needed.
- The SDK marks the extension's server wiring experimental. Invokta pins the
  SDK exactly and reviews each update (ADR 0056), and the public option is the
  opaque `McpSkills` handle, so a change in the SDK's wiring does not reach
  engine code.
- Per-caller skill catalogs, skills generated per request, and
  `resources/list_changed` on reload are out of scope; a catalog is fixed for
  the lifetime of the server that serves it.

## Decision evidence

- [SEP-2640: skills extension](https://github.com/modelcontextprotocol/modelcontextprotocol)
- [MCP specification 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28)
- `packages/mcp/test/skills.test.ts` lists, gets, reads, and verifies skills
  over HTTP on `2026-07-28` and stdio, reads them as resources on
  `2025-11-25`, and covers loading rules, symlinks, authentication, and a
  client that subscribes to resource list changes.
- `packages/mcp/test/web-runtime-portability.test.ts` serves a skill from the
  portable entry under the `workerd` condition.
- `examples/support-engine` publishes a `triage-ticket` skill beside its tool
  over stdio and HTTP, and its stdio entrypoint test reads it with
  `SkillsClient`.

# @invokta/mcp

MCP adapters and a plain-type client facade for Invokta Action Engines. The
adapters publish an engine's capabilities over MCP stdio and stateless
Streamable HTTP; the client facade connects to an MCP server and returns plain
JSON values.

The official MCP SDK is confined to this package
([ADR 0056](../../docs/adr/0056-mcp-sdk-v2-and-protocol-2026-07-28.md)). The
adapters serve MCP revision `2026-07-28` alongside the `2025-11-25` baseline.
No SDK type, transport object, schema, or credential crosses the public API.
The normative contracts live in [`docs/`](../../docs/README.md) and the ADRs; a
conflict between this file and an ADR is resolved in favor of the ADR.

## Serving an engine

```ts
import { serveMcpHttp, serveMcpStdio } from "@invokta/mcp";

await serveMcpStdio(engine, { principal });

const server = await serveMcpHttp(engine, {
  port: 3000,
  auth: { mode: "required", authenticate: (request) => resolve(request) },
});
```

Both adapters execute every tool call through `engine.invoke`, so the CLI,
direct calls, and MCP share one execution path. A capability with a
`deprecated` notice keeps its tool; the description starts with the notice and
`_meta["dev.invokta/deprecated"]` carries it as structured data
([ADR 0046](../../docs/adr/0046-stability-policy-capability-deprecation-and-contract-diff.md)). `serveMcpHttp` is stateless and
requires an explicit `auth` choice: `mode: "required"` with an `authenticate`
hook, or the deliberately verbose
`mode: "dangerously-disabled-for-development"`. When `auth.resourceMetadata` is
supplied, the server publishes the RFC 9728 protected resource metadata document
and answers unauthenticated requests with a `WWW-Authenticate` challenge naming
it. Authorization servers must use HTTPS; a loopback HTTP resource may name a
loopback HTTP authorization server for local development.

A `tools/call` request that carries `_meta.progressToken` receives the
capability's `context.reportProgress` reports as `notifications/progress` with
the same token, at most one per 100 ms, and a client that stops reading holds
at most one queued notification and one held report. Over HTTP, from both
`serveMcpHttp` and `createMcpHttpHandler`, that request alone is answered with
a request-scoped `text/event-stream` response that ends with the result; every
other request keeps the JSON response
([ADR 0043](../../docs/adr/0043-capability-progress-reporting-and-mcp-progress-notifications.md)).

The protocol endpoint is `/mcp` by default. `path` mounts it under a prefix so
several engines can share one origin, each behind its own loopback-bound
server and its own resource identifier
([ADR 0039](../../docs/adr/0039-configurable-mcp-http-mount-path.md)):

```ts
const orders = await serveMcpHttp(ordersEngine, {
  port: 3101,
  path: "/e/orders/mcp",
  allowedHosts: ["gateway.example.com"],
  auth: {
    mode: "required",
    authenticate,
    resourceMetadata: {
      resource: "https://gateway.example.com/e/orders/mcp",
      authorizationServers: ["https://gateway.example.com"],
    },
  },
});
```

A mount path is an absolute path of unreserved ASCII segments, at most 256
bytes, without a dot segment, an empty segment, percent encoding, a query, a
fragment, or a trailing slash, and its final segment is `mcp`. The resource
must use exactly that path, and its metadata is served at
`/.well-known/oauth-protected-resource<path>`.

Tool names are derived from capability IDs with `toMcpToolName`, which keeps
dotted domain IDs visible to clients that enforce `^[a-zA-Z0-9_-]{1,64}$`
([ADR 0025](../../docs/adr/0025-portable-mcp-tool-names.md)).
`validateMcpToolCatalog(engine)` fails closed with an
`McpToolNameCollisionError` when two capability IDs would publish the same tool
name.

Tool results carry the validated output as `structuredContent` and a JSON text
block. Top-level output properties annotated with standard JSON Schema content
keywords also become native `image`, `audio`, or `resource_link` blocks, with
the same behavior over stdio and HTTP
([ADR 0044](../../docs/adr/0044-rich-mcp-tool-result-content.md)):

```ts
output: z.object({
  chart: z
    .string()
    .meta({ contentEncoding: "base64", contentMediaType: "image/png" })
    .refine(isBase64), // an engine-owned linear validator
  report: z.object({
    uri: z.httpUrl().meta({ contentMediaType: "text/uri-list" }),
    name: z.string(),
  }),
}),
```

Prefer a plain string with a linear refinement over `z.base64()` for media:
its JSON Schema `pattern` exhausts the stack of AJV-based clients on values of
a few MiB. Each value maps independently: an invalid value, or a block type the
negotiated protocol revision does not define, stays in the text block, where
mapped base64 values are replaced by `[content N: <media type>]` placeholders.
More than 16 planned values fall back to the unchanged JSON result, and
unannotated outputs are never affected. `validateMcpToolCatalog` returns
`contentWarnings` for annotations that come close but will not map.

## Per-caller visibility

`serveMcpStdio`, `serveMcpHttp`, and `createMcpHttpHandler` accept an optional
synchronous `visibility({ principal, capabilityId })` predicate. A caller lists
only the tools it returns `true` for; any other tool answers `tools/call` with
the same "not found" protocol error as an unknown tool, without reaching
`engine.invoke`. The predicate sees a deep-frozen principal, a throw hides the
tool, and visibility never grants access: the access rule still runs on every
call. `@invokta/gateway` derives one from its rules as `gateway.visibility`.

```ts
await serveMcpHttp(engine, {
  auth: { mode: "required", authenticate },
  visibility: ({ principal, capabilityId }) =>
    !capabilityId.startsWith("admin.") ||
    principal?.attributes?.role === "admin",
});
```

## Serving skills

An engine can publish agent skills next to its tools with the MCP skills
extension (SEP-2640): a skill is a folder with a `SKILL.md` whose frontmatter
names it and says when to use it, plus any supporting files. Clients load each
description up front and read the rest only when the task calls for it
([ADR 0057](../../docs/adr/0057-skills-over-mcp.md)).

```text
skills/
  refund-policy/
    SKILL.md
    references/limits.md
```

```md
---
name: refund-policy
description: Decide whether an order qualifies for a refund before calling orders_refund.
---

# Refund policy

Check the order age, then read [the limits](references/limits.md).
```

```ts
import { loadMcpSkills, serveMcpHttp } from "@invokta/mcp";

const skills = await loadMcpSkills("./skills", { strict: true });
await serveMcpHttp(engine, { auth: { mode: "required", authenticate }, skills });
```

`loadMcpSkills` reads a folder on Node.js; `createMcpSkills(files)` builds the
same catalog from a record of paths to text or bytes and is also exported by
`@invokta/mcp/web`. `serveMcpStdio`, `serveMcpHttp`, and `createMcpHttpHandler`
accept the catalog as `skills`. Clients on revision `2026-07-28` use
`skills/list`, `skills/get`, and `resources/directory/read`, and verify each
file against its published size and SHA-256 digest; `2025-11-25` clients list
every `SKILL.md` with `resources/list` and read the same `skill://` files with
`resources/read`.

A skill's folder name must equal its `name`, and a skill holds at most 512
files and 16 MiB. A skill that breaks a rule is skipped and reported to
`onWarning`; `strict: true` rejects the load with an `McpSkillsError` listing
every problem. A folder catalog skips a skill that contains a symlink and
re-reads files from disk, checked against their digests. `prefix: "acme"`
serves `skill://acme/<skill>/…`. Skills sit behind the same authentication as
tools, but `visibility` filters tools only: every caller of an endpoint sees
the same skills.

## Serving from a Web-standard runtime

```ts
import { createMcpHttpHandler } from "@invokta/mcp/web";

const handler = createMcpHttpHandler(engine, {
  allowedHosts: ["engine.example.com"],
  auth: { mode: "required", authenticate },
});

export default { fetch: handler };
```

`createMcpHttpHandler` returns a `(request: Request) => Promise<Response>`
function with the same stateless boundary, options, and `engine.invoke` path as
`serveMcpHttp`, which is a Node.js listener over the same protocol
implementation ([ADR 0042](../../docs/adr/0042-web-standard-runtime-portability.md)).
The `@invokta/mcp/web` entry point imports no Node.js built-in module, so it can
be mounted in Hono, a Next.js route handler, or a Node.js server that accepts a
Fetch handler, and deployed to Cloudflare Workers, Deno, Bun, or Vercel Edge.
Node.js is verified by tests; the other runtimes are supported by design. A
host that forbids Node.js built-ins must resolve the `workerd` or `browser`
export condition, which selects the official SDK's Web shims
([ADR 0056](../../docs/adr/0056-mcp-sdk-v2-and-protocol-2026-07-28.md)).
Without `allowedHosts`, the handler accepts only the loopback host names. Fetch
joins repeated header fields, so authenticators must reject an `Authorization`
value that is not exactly one credential.

## Connecting as a client

```ts
import { connectMcpClient } from "@invokta/mcp";

const connection = await connectMcpClient({
  transport: "http",
  url: "https://engine.example.com/mcp",
  authentication: { type: "bearer", token },
});
const { tools } = await connection.listTools();
await connection.close();
```

A target is either `stdio` (command, args, cwd, env) or `http` (URL, plus
`none`, `bearer`, or `headers` authentication). Every failure is an
`McpClientError` carrying one of `INVALID_TARGET`, `SPAWN_FAILED`,
`CONNECTION_FAILED`, `AUTHENTICATION_FAILED`, `PROTOCOL_ERROR`,
`UNSUPPORTED_REGISTRATION`, `TIMEOUT`, `LIMIT_EXCEEDED`, or `CANCELLED`.

## Interactive OAuth

`beginMcpOAuthAuthorization` performs discovery, client registration (dynamic
client registration when advertised, or a configured pre-registered public
`clientId` on the target), and PKCE preparation, then returns one validated
authorization URL. `finish(code, { issuer })` exchanges the single-use code and
returns the same plain `McpClientConnection`; `issuer` is the callback's `iss`
parameter, required when the authorization server advertises RFC 9207
(`authorization_response_iss_parameter_supported`) and checked against the
discovered issuer. Tokens, PKCE material, and registration artifacts
stay in process memory and are cleared on `close` ([ADR
0023](../../docs/adr/0023-ephemeral-oauth-for-installed-mcp-inspection.md),
amended by [ADR
0031](../../docs/adr/0031-oauth-discovery-inspection-and-advertised-servers.md)
and [ADR
0055](../../docs/adr/0055-mcp-oauth-client-registration-strategies.md)).

An OAuth HTTP target may supply
`{ type: "oauth", clientId: "public-client", issuer: "https://issuer.example" }`
and optional `redirectUris` that allowlist the exact loopback callback URL.
The configured `issuer` must exactly match the discovered authorization-server
metadata `issuer` before the interactive flow proceeds. The facade validates the
authorization URL `redirect_uri` before returning it.

Protected resource metadata is read only from the MCP resource's own origin.
The authorization servers that document advertises are then trusted for
authorization-server metadata and, once that metadata validates with a matching
issuer, the endpoints it publishes — dynamic client registration, the
authorization endpoint, and the token endpoint — are trusted on their own
origins too, so an engine can delegate to a hosted identity provider that
serves its OAuth endpoints apart from its issuer.

## Inspecting OAuth discovery

```ts
import { inspectMcpOAuth } from "@invokta/mcp";

const inspection = await inspectMcpOAuth({
  transport: "http",
  url: "https://engine.example.com/mcp",
  authentication: { type: "oauth" },
});

for (const step of inspection.steps) {
  console.log(step.name, step.outcome, step.summary, step.hint ?? "");
}
```

```ts
function inspectMcpOAuth(
  target: McpOAuthClientTarget,
  options?: McpClientOperationOptions,
): Promise<McpOAuthInspection>;

interface McpOAuthInspection {
  readonly steps: readonly McpOAuthStep[];
  readonly ready: boolean;
}

interface McpOAuthStep {
  readonly name:
    | "challenge"
    | "resource-metadata"
    | "authorization-server-metadata"
    | "registration";
  readonly outcome: "ok" | "failed" | "skipped";
  readonly summary: string;
  readonly hint?: string;
  readonly detail?: McpJsonValue;
}
```

The inspection is read-only. It sends one unauthenticated MCP request to observe
the `401` challenge, reads the protected resource metadata and the first
advertised authorization server's RFC 8414 document, and reports the client
registration strategy the interactive flow would select (pre-registered public
client, dynamic client registration, or unsupported / not-yet-implemented CIMD).
It never authorizes, never registers, never sends a credential, and leaves
nothing behind.

Every step is reported. A step that needed the output of a failed step is
`skipped` and says so. A network error, an unexpected status, a malformed
document, or a document that fails validation is a `failed` step with a
one-line `summary` and a remediation `hint`; `detail` carries the document when
one was read. `ready` is `true` only when an interactive authorization could be
attempted. An `McpClientError` is thrown only for an invalid target descriptor
or a cancelled operation.

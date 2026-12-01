# ADR 0056: MCP SDK v2 and protocol `2026-07-28` alongside `2025-11-25`

- Status: Accepted
- Date: 2026-12-01
- Supersedes: [ADR 0006](0006-isolated-official-mcp-sdk-and-protocol-2025-11-25.md)

## Context

ADR 0006 pinned `@invokta/mcp` to the official MCP TypeScript SDK `1.32.2`,
whose newest revision is `2025-11-25`. The `1.x` line receives no further
protocol revisions. MCP revision `2026-07-28` replaces the `initialize`
handshake with per-request metadata (`server/discover` and the
`io.modelcontextprotocol/*` `_meta` envelope), and newer extensions such as
skills (SEP-2640) are defined only against it. Clients that implement those
extensions refuse a server that cannot speak `2026-07-28`.

The official SDK `2.x` line is split into `@modelcontextprotocol/server`,
`@modelcontextprotocol/client`, and `@modelcontextprotocol/core`. Version
`2.4.0` serves both protocol eras from one low-level `Server`: a connection or
request is classified as legacy (`2025-x`) or modern (`2026-07-28`), and the
handlers are shared.

## Decision

`@invokta/mcp` depends on `@modelcontextprotocol/server`,
`@modelcontextprotocol/client`, and `@modelcontextprotocol/core`, each pinned
exactly to `2.4.0` in the package manifest and lockfile. The supported protocol
revisions are `2026-07-28` and every legacy revision the SDK negotiates, with
`2025-11-25` remaining the baseline. Every other rule of ADR 0006 still holds:
SDK imports and types stay private to the package, the adapter uses the
low-level `Server` so capability Standard JSON Schemas remain authoritative,
every tool execution converges on `engine.invoke`, SDK updates are reviewed for
protocol support, exports, release notes, and security fixes, and the falsy
request-ID adapter, the bounded stdio read buffer, and the pipe-teardown rules
are unchanged.

**HTTP.** The boundary checks of ADR 0006, ADR 0039, and ADR 0042 (Host and
Origin, mount path, media types, bounded strict UTF-8 body, single JSON-RPC
message) run unchanged before any SDK code. The parsed request is then
classified with the SDK's `isLegacyRequest`:

- A legacy request is served, as before, by a per-request
  `WebStandardStreamableHTTPServerTransport` that answers JSON, or SSE when the
  request asks for progress notifications.
- A modern request is served by a per-request `createMcpHandler` with
  `legacy: "reject"`, so a request that reaches it is never reinterpreted as
  legacy, and with SSE only when the request asks for progress.

Both paths stay stateless: no session, resumption, event store, or standalone
server-to-client stream. A request carrying an `MCP-Protocol-Version` that is
neither a known legacy revision nor accompanied by a valid modern envelope is
answered by the modern validation with `-32602`.

**stdio.** `serveMcpStdio` uses the SDK's `serveStdio`, which pins each
connection to the era of its opening exchange. Closing the transport, the
listener cleanup, and the read-buffer limit behave as before; the adapter
removes the SDK's late stdout error listener on close so no process listener
leaks.

**Tool content revision.** The revision that gates rich content (ADR 0044) is
read, in order, from the request's `_meta` envelope, the HTTP
`MCP-Protocol-Version` header, and the connection's negotiated revision, and
defaults to `2025-03-26` as before.

**Client facade.** `connectMcpClient` keeps the SDK's default legacy
negotiation, so its wire behavior is unchanged. `listTools(cursor)` still
returns exactly one page, because the v2 `Client.listTools()` would aggregate
every page. The SDK's new OAuth flow errors keep their facade codes: a rejected
dynamic registration is `AUTHENTICATION_FAILED`, and an issuer, authorization
server, or insecure token endpoint mismatch is `PROTOCOL_ERROR`. Client
information is bound to its issuer, as the SDK now requires. The SDK also
enforces RFC 9207: when the authorization server advertises
`authorization_response_iss_parameter_supported`, the callback's `iss` must
equal the discovered issuer. `McpOAuthAuthorization.finish` therefore accepts
an optional `issuer`, and the devtools callback routes forward a single `iss`
parameter and reject a repeated one; a missing or different issuer fails the
completion with `AUTHENTICATION_FAILED` before any token exchange.

**Web runtimes.** `@modelcontextprotocol/server` selects its runtime shims
through export conditions. A host that forbids Node.js built-ins must resolve
the `workerd` or `browser` condition, which Cloudflare's and the common edge
bundlers do. Deno and Bun accept the default Node.js shim. The portability test
runs the portable entry with `--conditions=workerd`.

The examples keep using `@modelcontextprotocol/sdk` `1.32.2` as clients; they
exercise the legacy era and are outside the published packages.

## Consequences

- Clients on `2026-07-28` can connect to Invokta engines, which is the
  prerequisite for MCP extensions such as skills.
- Existing `2025-11-25` clients see the same behavior on stdio and HTTP.
- The package carries three SDK dependencies instead of one, still isolated
  behind neutral adapter types.
- A Fetch host on a Web-only runtime must resolve a non-Node export condition.

## Decision evidence

- [MCP specification 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28)
- [MCP specification 2025-11-25](https://modelcontextprotocol.io/specification/2025-11-25)
- [SEP-2640: skills extension](https://github.com/modelcontextprotocol/modelcontextprotocol)
- [MCP TypeScript SDK releases](https://github.com/modelcontextprotocol/typescript-sdk/releases)
- `packages/mcp/test/protocol-revisions.test.ts` serves `2026-07-28` and
  `2025-11-25` clients from the same HTTP handler and stdio adapter.

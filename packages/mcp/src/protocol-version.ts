import {
  DEFAULT_NEGOTIATED_PROTOCOL_VERSION,
  PROTOCOL_VERSION_META_KEY,
  type Server,
  type ServerContext,
  SUPPORTED_PROTOCOL_VERSIONS,
} from "@modelcontextprotocol/server";

function supportedProtocolVersion(value: unknown): string | undefined {
  return typeof value === "string" &&
    SUPPORTED_PROTOCOL_VERSIONS.includes(value)
    ? value
    : undefined;
}

/**
 * The MCP revision that governs one request, so a tool result only uses
 * content block types that revision defines (ADR 0044).
 *
 * A 2026-07-28 request names its revision in the per-request envelope the SDK
 * has already validated. A stateless 2025-era HTTP request carries it in the
 * `MCP-Protocol-Version` header, which the SDK transport has also validated.
 * A 2025-era stdio request uses the revision negotiated by `initialize`. A
 * request without any of them uses the revision the specification assumes.
 */
export function protocolVersionFor(server: Server, ctx: ServerContext): string {
  // The public envelope type hides its wire-only keys.
  const envelope = ctx.mcpReq.envelope as
    | Readonly<Record<string, unknown>>
    | undefined;
  const version =
    supportedProtocolVersion(envelope?.[PROTOCOL_VERSION_META_KEY]) ??
    (ctx.http?.req === undefined
      ? // Deprecated only for 2026-07-28 requests, which the envelope covers.
        supportedProtocolVersion(server.getNegotiatedProtocolVersion())
      : supportedProtocolVersion(
          ctx.http.req.headers.get("mcp-protocol-version"),
        ));
  return version ?? DEFAULT_NEGOTIATED_PROTOCOL_VERSION;
}

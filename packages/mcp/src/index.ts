import process from "node:process";
import type { Writable } from "node:stream";

import type { CapabilityMap, Engine, Principal } from "@invokta/core";
import {
  type JSONRPCMessage,
  serializeMessage,
} from "@modelcontextprotocol/server";
import {
  type StdioServerHandle,
  StdioServerTransport,
  serveStdio,
} from "@modelcontextprotocol/server/stdio";

export {
  beginMcpOAuthAuthorization,
  connectMcpClient,
  inspectMcpOAuth,
  isForbiddenMcpClientHeader,
  type McpClientConnection,
  McpClientError,
  type McpClientErrorCode,
  type McpClientOperationOptions,
  type McpClientServerInfo,
  type McpClientTarget,
  type McpClientTool,
  type McpClientToolPage,
  type McpClientToolResult,
  type McpJsonValue,
  type McpOAuthAuthorization,
  type McpOAuthAuthorizationOptions,
  type McpOAuthClientAuthentication,
  type McpOAuthClientTarget,
  type McpOAuthFinishOptions,
  type McpOAuthInspection,
  type McpOAuthStep,
  type McpOAuthStepName,
} from "./client.js";

export {
  type McpHttpAuthenticationRequest,
  type McpHttpAuthOptions,
  type McpHttpHandlerOptions,
  type McpHttpHeaderView,
  type McpHttpProtectedResourceMetadata,
  type McpHttpServerAddress,
  type McpHttpServerHandle,
  type ServeMcpHttpOptions,
  serveMcpHttp,
} from "./http.js";
export {
  type McpCapabilityVisibility,
  McpToolNameCollisionError,
  validateMcpToolCatalog,
} from "./protocol-server.js";
export type {
  McpToolCatalogReport,
  McpToolContentWarning,
  McpToolContentWarningCode,
} from "./tool-content.js";
export {
  createMcpSkills,
  type McpSkills,
  McpSkillsError,
  type McpSkillsOptions,
  type McpSkillSummary,
  type McpSkillWarning,
} from "./skills.js";
export { loadMcpSkills } from "./skills-node.js";
export { toMcpToolName } from "./tool-name.js";
export { createMcpHttpHandler, type McpHttpHandler } from "./web.js";

import {
  bindVisibility,
  createMcpServer,
  type McpCapabilityVisibility,
  optionalVisible,
  snapshotVisibility,
} from "./protocol-server.js";
import { preserveFalsyRequestIds } from "./request-id-transport.js";
import { type McpSkills, snapshotSkills } from "./skills.js";

export interface ServeMcpStdioOptions {
  readonly principal?: Principal | null;
  readonly maxReadBufferBytes?: number;
  /** Lists and serves only the capabilities visible to `principal`. */
  readonly visibility?: McpCapabilityVisibility;
  /** Skills served next to the tools over MCP (ADR 0057). */
  readonly skills?: McpSkills;
}

const DEFAULT_MAX_READ_BUFFER_BYTES = 10 * 1024 * 1024;

class CallbackStdioServerTransport extends StdioServerTransport {
  private readonly pendingSends = new Set<Promise<void>>();
  private closing: Promise<void> | undefined;

  constructor(
    private readonly output: Writable,
    maxReadBufferBytes: number,
    private readonly onClosed: () => void,
  ) {
    super(process.stdin, output, { maxBufferSize: maxReadBufferBytes });
  }

  override send(message: JSONRPCMessage): Promise<void> {
    if (this.closing !== undefined) {
      return Promise.reject(new Error("The MCP stdio transport is closed."));
    }
    const pending = new Promise<void>((resolve, reject) => {
      this.output.write(serializeMessage(message), (error) => {
        if (error === undefined || error === null) resolve();
        else reject(error);
      });
    });
    this.pendingSends.add(pending);
    const forget = (): void => {
      this.pendingSends.delete(pending);
    };
    void pending.then(forget, forget);
    return pending;
  }

  override close(): Promise<void> {
    this.closing ??= this.closeOnce();
    return this.closing;
  }

  private async closeOnce(): Promise<void> {
    await super.close();
    this.onClosed();
    if (!this.output.destroyed) {
      // Writable.destroy() does not interrupt an active libuv pipe write.
      const nativeHandle =
        this.pendingSends.size === 0
          ? undefined
          : (
              this.output as Writable & {
                readonly _handle?: { close(): void };
              }
            )._handle;
      this.output.destroy();
      nativeHandle?.close();
    }
    while (this.pendingSends.size > 0) {
      await Promise.allSettled([...this.pendingSends]);
    }
    // The SDK keeps this listener to swallow late write errors; the adapter
    // contains those itself and leaves the process streams as it found them.
    this.output.off("error", this._onstdouterror);
  }
}

function isBrokenPipe(error: Error): boolean {
  return (error as NodeJS.ErrnoException).code === "EPIPE";
}

export async function serveMcpStdio<Capabilities extends CapabilityMap>(
  engine: Engine<Capabilities>,
  options: ServeMcpStdioOptions = {},
): Promise<void> {
  const maxReadBufferBytes =
    options.maxReadBufferBytes ?? DEFAULT_MAX_READ_BUFFER_BYTES;
  if (!Number.isSafeInteger(maxReadBufferBytes) || maxReadBufferBytes <= 0) {
    throw new TypeError("maxReadBufferBytes must be a positive safe integer.");
  }
  const visibility = snapshotVisibility(options.visibility);
  const skills = snapshotSkills(options.skills);
  const principal = options.principal ?? null;
  const visible = optionalVisible(bindVisibility(visibility, principal));
  let handle: StdioServerHandle | undefined;
  let readBufferFailure: Error | undefined;
  const transport = new CallbackStdioServerTransport(
    process.stdout,
    maxReadBufferBytes,
    () => {
      requestClose(readBufferFailure);
      if (readBufferFailure !== undefined && !process.stdin.destroyed) {
        process.stdin.destroy();
      }
    },
  );
  let resolveLifetime!: (failure: Error | undefined) => void;
  const lifetime = new Promise<Error | undefined>((resolve) => {
    resolveLifetime = resolve;
  });
  let closing: Promise<void> | undefined;
  let closeRequested = false;

  const cleanup = (): void => {
    process.stdin.off("end", closeFromInput);
    process.stdin.off("close", closeFromInput);
    process.stdout.off("error", closeFromOutput);
  };
  const requestClose = (failure?: Error): void => {
    if (closeRequested) return;
    closeRequested = true;
    closing = (async () => {
      try {
        await handle?.close();
        // The entry does not wait for a transport that closed itself.
        await transport.close();
        resolveLifetime(
          failure === undefined || isBrokenPipe(failure) ? undefined : failure,
        );
      } catch (cause) {
        resolveLifetime(
          cause instanceof Error
            ? cause
            : new Error("Failed to close the MCP stdio server."),
        );
      } finally {
        cleanup();
      }
    })();
  };
  function closeFromInput(): void {
    requestClose();
  }
  function closeFromOutput(error: Error): void {
    requestClose(error);
  }

  const onerror = (error: Error): void => {
    if (
      error.message ===
      `ReadBuffer exceeded maximum size of ${maxReadBufferBytes} bytes`
    ) {
      readBufferFailure = new Error(
        `The MCP stdio read buffer exceeded the configured limit of ${maxReadBufferBytes} bytes.`,
        { cause: error },
      );
    }
  };

  process.stdin.once("end", closeFromInput);
  process.stdin.once("close", closeFromInput);
  process.stdout.on("error", closeFromOutput);

  try {
    // The opening exchange pins each connection to one era (ADR 0056).
    handle = serveStdio(
      () =>
        createMcpServer(engine, {
          principal,
          source: "mcp-stdio",
          ...visible,
          ...(skills === undefined ? {} : { skills }),
        }),
      { transport: preserveFalsyRequestIds(transport), onerror },
    );
    if (process.stdin.readableEnded || process.stdin.destroyed) requestClose();
    const failure = await lifetime;
    if (failure !== undefined) throw failure;
  } catch (cause) {
    requestClose();
    await closing;
    throw cause;
  } finally {
    cleanup();
  }
}

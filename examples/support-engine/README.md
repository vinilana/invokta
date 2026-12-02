# Support engine example

This example publishes one domain capability, `support.classify-ticket`, through
the direct API, CLI, MCP stdio, stateless MCP HTTP, and plain HTTP JSON. The
capability and its business rules are defined once; every adapter reaches them
through `engine.invoke`.

The example is deterministic and makes no network or model-provider calls. Its
rule-based classifier is an infrastructure adapter that can be replaced by a
model-backed adapter without changing the capability contract.

## Architecture

```text
direct / CLI / MCP stdio / MCP HTTP / HTTP JSON
                |
                v
           engine.invoke
                |
                v
     support.classify-ticket
       |        |          |
       v        v          v
 repository  classifier  permission checker
```

- `src/application/ports.ts` owns the repository, classifier, and permission
  interfaces.
- `src/capabilities/classify-ticket.ts` owns the stable Zod 4 input/output
  contract, the declared `TICKET_NOT_FOUND` domain error, domain access rule,
  timeout, and handler.
- `src/infrastructure/` contains deterministic adapters for local use.
- `src/engine.ts` is the composition root. Dependencies enter through an
  explicit factory; there is no container or service locator.
- `src/direct.ts`, `src/cli.ts`, `src/mcp-stdio.ts`, `src/mcp-http.ts`, and
  `src/http.ts` are the five inbound entrypoints. `src/bearer-authentication.ts`
  holds the one development authenticator both HTTP entrypoints share.

The permission checker is intentionally a domain port. The access rule receives
the validated ticket ID and the trusted `Principal`, then asks for the
`ticket:classify` decision. A denied decision prevents the repository and
classifier from running.

A missing ticket is a declared domain error rather than a generic failure. The
capability declares `TICKET_NOT_FOUND` with a `{ ticketId }` details schema and
raises it with `CapabilityError`; the engine validates the code and details
against that declaration and every channel reports the same `DOMAIN_ERROR`:

```json
{"code":"DOMAIN_ERROR","message":"The requested ticket does not exist.","publicDetails":{"code":"TICKET_NOT_FOUND","retryable":false,"details":{"ticketId":"T-404"}}}
```

The local operator may access `T-404`, which the in-memory repository does not
contain, so it demonstrates this outcome. `describe` publishes the declaration
under `errors`.

## Run the example

From the repository root, build the framework packages first:

```sh
yarn build
```

Invoke the capability directly:

```sh
node examples/support-engine/dist/direct.js
```

Use the CLI:

```sh
node examples/support-engine/dist/cli.js list
node examples/support-engine/dist/cli.js describe support.classify-ticket
node examples/support-engine/dist/cli.js run support.classify-ticket --input '{"ticketId":"T-123"}'
node examples/support-engine/dist/cli.js run support.classify-ticket --input '{"ticketId":"T-404"}'
```

The last command exits with code `1` and writes the `TICKET_NOT_FOUND` domain
error to standard error inside `{"error": ...}`.

Start the MCP stdio adapter from an MCP host configuration:

```sh
node examples/support-engine/dist/mcp-stdio.js
```

Starting stdio with `node` keeps package-manager status messages out of the MCP
protocol stream.

Start the stateless MCP HTTP adapter on the loopback default:

```sh
SUPPORT_ENGINE_BEARER_TOKEN=development-only-token \
  node examples/support-engine/dist/mcp-http.js
```

Start the plain HTTP JSON adapter, which defaults to port 3001 so it can run
beside MCP HTTP:

```sh
SUPPORT_ENGINE_BEARER_TOKEN=development-only-token \
  node examples/support-engine/dist/http.js
```

Then, from another terminal:

```sh
curl -sS http://127.0.0.1:3001/capabilities/support.classify-ticket \
  -H 'authorization: Bearer development-only-token' \
  -H 'content-type: application/json' \
  -d '{"ticketId":"T-123"}'
curl -sS http://127.0.0.1:3001/openapi.json \
  -H 'authorization: Bearer development-only-token'
```

`createSupportHttpHandler` in `src/http.ts` returns the same routes as a
Web-standard `fetch` handler for Deno, Bun, or a Workers runtime.

Both HTTP entrypoints require a bearer token and never read identity from the
tool input or request body. Their shared literal token comparison is only a
deterministic demonstration of the framework's authentication hook. A real
deployment must replace it with the organization's existing IdP library, token
introspection, or trusted identity proxy. The capability-level permission
checker remains responsible for domain authorization.

## Publish a skill with the tools

Tools say what the engine can do; a skill says how and when to use them. The
`skills/` folder holds one agent skill, `triage-ticket`: a `SKILL.md` that tells
a client how to call `support_classify-ticket` and what to do with its answer,
and `references/routing.md`, the queue for each category. `src/support-skills.ts`
loads the folder with `loadMcpSkills(..., { strict: true })`, and both MCP
entrypoints pass the catalog as `skills`:

```ts
await serveMcpStdio(engine, {
  principal: localPrincipal,
  skills: await loadSupportSkills(),
});
```

A client on MCP revision `2026-07-28` finds the skill with `skills/list` and
reads its files as `skill://triage-ticket/...` resources, each checked against
the published SHA-256 digest; an older client finds `SKILL.md` with
`resources/list` and reads the same files with `resources/read`. Add a skill by
adding a folder whose name equals the `name` in its `SKILL.md` frontmatter. Over
HTTP the skills sit behind the same bearer authentication as the tool, and every
authenticated caller sees the same skills, so a skill must hold nothing a caller
may not read. See [ADR 0057](../../docs/adr/0057-skills-over-mcp.md).

## Replace the deterministic adapters

Implement `TicketRepository`, `TicketClassifier`, or `PermissionChecker`, then
pass the implementations to `createSupportEngine`. A model-backed classifier
must honor the supplied `AbortSignal`; the runtime also enforces the capability's
30-second timeout. No adapter change is required when these outbound
implementations change.

## Verify the example

```sh
yarn workspace @invokta/example-support test
yarn workspace @invokta/example-support typecheck
yarn workspace @invokta/example-support build
```

## Inspect and gate this engine

```sh
yarn workspace @invokta/example-support devtools
yarn workspace @invokta/example-support devtools:doctor
yarn workspace @invokta/example-support check:mcp
```

`devtools` rebuilds on change and serves the engine on the printed
`http://localhost:<port>/` URL. Its Playground emulates one call through the
direct, CLI, MCP stdio, or MCP HTTP path under the development `Principal` you
select, and records what that adapter exchanged. `devtools:doctor` runs the
read-only engine checks and reports whether an `invokta.mcp.json` manifest sits
next to the project. `check:mcp` is the build-time conformance gate from
[ADR 0026](../../docs/adr/0026-generated-engine-mcp-conformance-gate.md): it
fails when two capability IDs derive the same portable MCP tool name, before an
adapter starts or the engine is installed.

# Validation record

- Last reviewed: 2026-12-09
- Public API changes: standalone atomic capability and capability-library
  creators accepted in ADR 0014; engine and capability-library agent
  instruction aliases accepted in ADR 0015; generated development skills
  accepted in ADR 0016; engine-scoped MCP uninstall accepted in ADR 0017;
  interactive engine creator profiles and the public deploy scaffold planner
  accepted in ADR 0018; GitHub example import for `create-invokta-engine`
  accepted in ADR 0020; the `@invokta/devtools` dev server and doctor accepted
  in ADR 0021; MCP installation inspection and homologation accepted in
  ADR 0022; ephemeral OAuth for installed MCP inspection accepted in ADR 0023;
  the production MCP OAuth integration boundary accepted in ADR 0024; portable
  MCP tool names accepted in ADR 0025; generated engine MCP conformance accepted
  in ADR 0026; Windows installer ownership identity accepted in ADR 0027;
  devtools adapter emulation accepted in ADR 0028; selectable HTTP
  authentication accepted in ADR 0029; project entry points accepted in ADR
  0030; advertised authorization servers and OAuth discovery inspection
  accepted in ADR 0031; CLI installation inspection and homologation
  accepted in ADR 0032; and the workbench launcher with workbench selection
  accepted in ADR 0033; harness configuration variants and VS Code remote user
  scope accepted in ADR 0034; example archive path and subtree validation
  accepted in ADR 0035; engine-owned outbound connectors accepted in ADR 0036;
  typed connector definitions accepted in ADR 0037; guided OpenAPI
  capability import accepted in ADR 0038; and the configurable MCP HTTP
  mount path accepted in ADR 0039; installer support for those mounted URLs
  accepted in ADR 0040; multiple managed installation removal accepted in
  ADR 0041; Web-standard runtime portability for the core and MCP HTTP
  accepted in ADR 0042; capability progress reporting and MCP progress
  notifications accepted in ADR 0043; rich MCP tool result content accepted in
  ADR 0044; declared domain errors accepted in ADR 0045; the stability policy,
  capability deprecation, and contract diff accepted in ADR 0046;
  schema-derived CLI flags and capability help accepted in ADR 0047; the plain
  HTTP JSON adapter with OpenAPI export accepted in ADR 0048; the JWT bearer
  authentication helper accepted in ADR 0049; OpenTelemetry instrumentation
  from engine events accepted in ADR 0050; typed capability middleware
  composition accepted in ADR 0051; per-caller capability visibility in the
  MCP and HTTP adapters accepted in ADR 0052; the Action Engine gateway
  package accepted in ADR 0053; and search-based tool discovery for gateways
  accepted in ADR 0054.
- Architectural conventions: ADR 0036 defines engine-owned outbound connectors;
  ADR 0037 adds their optional typed core authoring definition without changing
  capability contracts, the error-code taxonomy, or the execution path.

## Reuse evidence

The repository exercises Action Engines across independent domains and
execution channels:

| Evidence | Domain behavior | Channels or consumers |
| --- | --- | --- |
| `examples/hello-engine` | Minimal onboarding action | Direct, CLI, MCP stdio, MCP HTTP |
| `examples/support-engine` | Ticket classification with domain authorization and a declared domain error | Direct, CLI, MCP stdio, MCP HTTP, plain HTTP JSON, independent MCP harness |
| `examples/crawl-engine` | Firecrawl outbound connector behind `WebCrawler` | Direct, CLI, MCP stdio, MCP HTTP |
| `examples/image-engine` | Replaceable multi-provider image connectors | Direct, CLI, MCP stdio, MCP HTTP |
| `examples/observability-engine` | Bounded Sentry, Datadog, and New Relic connectors with OpenTelemetry instrumentation | Direct, CLI, MCP stdio, MCP HTTP |
| `examples/obsidian-context-engine` | Bounded read-only filesystem connector | Direct, CLI, MCP stdio, MCP HTTP |
| `examples/composed-engine` | Local, atomic, and library capability composition | Direct, CLI, MCP stdio, MCP HTTP, tooling build gate |
| `examples/agent-session-engine` | Durable task and handoff state through a filesystem connector | Direct, CLI, MCP stdio, MCP HTTP, harness hooks |

The support harness uses the official MCP client and imports no Invokta runtime
package. Tool discovery and invocation therefore demonstrate that an independent
consumer can use the protocol surface without coupling to engine code.

## Current delivery gates

- `yarn run check` on Node.js 24.22.3 and Yarn 1.22.22 passes typecheck, lint,
  formatting, 4,233 of 4,235 tests in 272 files, V8 coverage, and the full
  TypeScript build, followed by 19 example gates. A root container skips two
  tests: the intentional container test and a privilege-dependent deploy test.
  Coverage is 81.54% statements, 77.84% branches, 84.77% functions, and 82.57%
  lines. CI runs the same gate on Node.js 24.20.0.
- `yarn release:verify` passes for 0.10.0: metadata alignment and
  clean tarball inspection for all 14 public packages, isolated ESM imports,
  all four packed engine profiles, authenticated MCP HTTP exchange, DevTools
  doctor checks, and the
  atomic and capability-library creator smoke tests. See the release records
  below for the npm version it needs.
- `yarn validate` in `apps/docs` passes 16 route and link contract tests, zero
  Astro diagnostics, and the 60-page production site build.
- The 2026-11-18 release audits report zero vulnerabilities across 310 audited
  root packages and 571 documentation packages. The standalone OAuth example's
  independent npm lockfile also reports zero; see the release records below.

## Boundaries exercised

- Input and output use the same Standard Schema and Standard JSON Schema
  declarations across direct, CLI, and MCP execution.
- All inbound adapters converge on `engine.invoke`; none duplicates validation,
  authorization, execution, or output validation.
- MCP stdio keeps stdout protocol-only and propagates cancellation within one
  connection lifetime.
- MCP HTTP authenticates at the request boundary, authorizes in the core, and
  creates no cross-request session state.
- Capability composition preserves explicit imports and fails deterministically
  on effective-ID collisions.
- Network- and filesystem-backed examples construct outbound connectors
  explicitly through `defineConnector`, reject invalid configuration before
  I/O, inject only engine-owned ports into capabilities, propagate cancellation,
  translate external values, bound provider and filesystem work, and keep
  credentials and raw external payloads out of public errors and internal
  causes.
- Core connector tests prove inert definition, synchronous Standard Schema
  v1 validation and transformation, object-rooted frozen lossless configuration,
  opaque dependency identity, frozen named-port containers, sanitized
  configuration failures, and explicit injection into capabilities. The crawl
  composition root exercises the same public helper without publishing connector
  metadata through its engine. Provider examples cancel declared-oversized
  response bodies before returning their bounded failures.
- The creators, installer, and deploy packages remain outside the capability
  call graph and exercise only their documented project creation, local
  configuration, and generation authority. Injected fetch harnesses cover
  `create-invokta-engine --example` resolution, download, package-name rewrite,
  cancellation before archive download, and mutual exclusion with `--profile`
  without live network access.
- Generated engine `AGENTS.md` and `develop-invokta-project` guidance distinguish
  capabilities from outbound connectors and preserve explicit, port-only
  connector composition without adding a generated connector to the minimal
  deterministic starter.
- OpenAPI-generated projects place operation plans and HTTP behavior inside one
  typed outbound connector, validate allowlisted configuration synchronously at
  the executable composition root, inject only narrow operation ports into the
  pure engine assembly, validate external responses before returning port
  values, and keep connector metadata out of the engine catalog. Fake-port tests
  import only the pure assembly and require no credentials or network access.
- Packed creator smoke tests generate the exact `complete`, `mcp-stdio`,
  `mcp-http`, and `cli` file sets from release tarballs. Every profile installs,
  type-checks, tests, builds, and invokes the shared capability directly and
  through each selected adapter. Profiles containing HTTP prove byte identity
  with the immutable `@invokta/deploy/scaffold` plan, refusal by the untouched
  authentication stub through one sanitized, stack-free diagnostic, and an
  authenticated official MCP client exchange after replacing only that stub.
  The complete profile also verifies its exact build-first `mcp:install` and
  build-free `mcp:uninstall` paths. Tests verify
  that generated engine and capability-library
  projects contain a regular `AGENTS.md`, a symbolic-link `CLAUDE.md`, and the
  exact relative target `AGENTS.md`. All three generated project types contain
  a valid `develop-invokta-project` skill with tailored contract and composition
  guidance and deterministic UI metadata. Packed tests also build generated
  atomic and library packages, compose their public root exports through
  `@invokta/core`, and invoke them through `engine.invoke`. Installer tests
  cover local manifests, remote descriptors, multi-client transactions,
  lifecycle management, engine-scoped preflight and removal, eleven target
  adapters, and forbidden process, network, and write sentinels.

## Ownership conclusions

Invokta supplies stable contracts, a small execution kernel, inbound adapters,
explicit composition, and bounded supporting tools. Custom engines continue to own model
and data providers, prompts, domain policies, evaluation, observability,
dependency lifecycle, and production risk controls.

The examples validate framework reuse; they do not claim provider quality,
production identity assurance, evaluation coverage, cost control, incident
readiness, privacy compliance, or safety for a particular domain. Those claims
require evidence from the engine and its deployment environment.

## Mounted installer URLs (ADR 0040)

Issue #75 was reproduced with `install --http brain` and a Gateway resource at
`http://127.0.0.1:3100/e/brain/mcp`. Test-first validation found seven failures in
remote-source/registry/state acceptance and six in target inverse conversion.
After the shared URL validator change, all 698 installer tests passed, followed
by the full repository gate and the documentation application's validation.

The exact `npx @invokta/installer install --http brain` command was also exercised
from the rebuilt source checkout against that URL. It reached client selection;
the smoke test cancelled before confirmation or configuration writes. The live
endpoint returned the expected OAuth 401 challenge and its path-specific RFC 9728
metadata. No capability was invoked and no OAuth credentials were acquired.
This initial smoke verified the source build. Installer 0.8.1 and earlier reject
mounted endpoints; the compatible release is 0.8.2.

## Release 0.8.2 preparation

The release synchronizes all 10 public package versions, exact internal pins,
example manifests, release assertions, and MCP client identification. The
self-hosted OAuth example's committed lockfile uses integrity values derived
from the matching locally packed artifacts. The changelog and installer
reference identify 0.8.2 as the mounted-URL fix from ADR 0040.

The full repository and documentation gates and both audits were rerun
for this release. These results establish local preparation evidence;
publication requires the annotated release tag's successful GitHub Actions
workflow and its protected npm environment approval.

The first release PR CI run exposed a 25 ms deadline in the existing session
lock recovery test. The successful recovery path now uses the store's normal
lock budget; the live-owner rejection still exercises the short deadline.
The CI timeout is the RED evidence. All 14 session example tests and the full
repository gate passed after this test-only correction, with 3,178 passing tests
and one intentional skip for that release.

## Release 0.8.2 example lockfile follow-up

Registry verification found that three local tarballs had executable command
file modes while CI's tarballs used regular file modes. Every archived file's
content matched, but the different modes changed the installer, deploy, and
devtools integrity hashes. The example lockfile now uses the published hashes.

An isolated `npm ci` also exposed the missing `@invokta/tooling@0.8.2` entry.
After synchronizing that entry with the manifest, `npm ci --ignore-scripts
--no-audit --no-fund` installed all 211 packages successfully. This follow-up
changes example metadata and release guidance, not the published packages.

## Multiple managed installation removal (ADR 0041)

The first focused regression installed the same mounted HTTP engine in two
isolated client configurations. Against the previous implementation, removal
left the Cursor installation and its state record behind after removing only
Codex. After switching argument-free removal to the shared multiselect prompt,
that test passed.

All 12 new session tests pass against real temporary configuration and state
files. They cover one confirmation, empty and cancelled selection, refused and
cancelled confirmation without writes, unknown-choice rejection, deterministic
deduplication, several engines in one client, preservation of unselected and
drifted entries, locked revalidation with partial failures, native and detached
disabled entries, and distinct persisted descriptors for the same engine in
different clients. Removal requires no runtime or credential values. The full
repository and documentation gates passed with the current totals above.

A terminal smoke test of the built CLI showed 16 unselected installations. The
`A` shortcut selected every eligible entry, Enter displayed all engine/client
pairs, and the single confirmation defaulted to No. Refusing returned exit
status 0. SHA-256 comparisons proved all nine involved configuration and state
files byte-identical afterward; no live installation was removed.

This evidence initially covered the source build: published installer 0.8.2
removes one interactively selected installation per command. The feature slice
did not change release versions or publish packages; release 0.9.0 carries the
multiple-selection behavior.

## Release 0.9.0 preparation

The release follows the repository's minor-version policy for added
functionality. It synchronizes all 10 public versions, exact internal package
and example pins, release assertions, and MCP client identification. The
changelog and installer reference identify 0.9.0 as the multiple-removal
release from ADR 0041. This preparation is metadata-only and adds no executable
behavior, so it uses the documentation/tooling exception to a new RED test; the
feature's RED/GREEN evidence remains recorded above.

The full repository gate passes with 3,190 tests and one intentional skip, the
coverage totals above, and 19 example gates. The documentation gate passes all
15 tests, zero Astro diagnostics, and 49 built pages. Both dependency audits
were rerun with the counts above. A clean throwaway checkout produced all 10
release tarballs; the self-hosted OAuth example's seven locked Invokta packages
use those artifacts' SHA-512 integrity values, derived before a workspace
installation can alter generated command file modes. No dependency versions
outside the Invokta package set changed.

`yarn release:pack` passes all 10 package dry-runs. `yarn release:verify` passes
from the staged release tree, including clean tarballs, isolated ESM imports,
all four generated engine profiles, authenticated MCP HTTP, DevTools doctor,
and atomic and capability-library consumers. Publication remains subject to
the release PR CI, the annotated tag's Verify job, and the protected npm
environment. Registry integrity and a clean example `npm ci` must be checked
again after publication.

## Dependency refresh (2026-09-06)

The refresh consolidates Dependabot PRs #64 through #68 from the released
0.9.0 mainline. Current stable versions were checked against npm metadata and
upstream releases, replacing superseded PR targets without changing package
release versions or adding framework contracts.

| Dependency | Updated version | Upstream reference |
| --- | --- | --- |
| `@humanwhocodes/momoa` | 3.3.13 | [Release](https://github.com/humanwhocodes/momoa/releases/tag/momoa-js-v3.3.13) |
| `@biomejs/biome` | 2.5.12 | [Release](https://github.com/biomejs/biome/releases/tag/%40biomejs/biome%402.5.12) |
| `jose` | 6.2.12 | [Release](https://github.com/panva/jose/releases/tag/v6.2.12) |
| `oidc-provider` | 9.12.2 | [Release](https://github.com/panva/node-oidc-provider/releases/tag/v9.12.2) |
| `@types/pg` | 8.23.1 | [Package](https://www.npmjs.com/package/@types/pg/v/8.23.1) |

The installer package-boundary assertion was updated first and failed while
the manifest still pinned Momoa 3.3.10. After updating the dependency, all 74
focused parser, manifest, OAuth-provider, and DevTools integration tests passed.
The full repository gate passed after deduplicating the MCP SDK's compatible
`jose` range onto 6.2.12: 3,190 tests, one intentional skip, unchanged coverage,
and 19 example gates. No application source changes were required.

Review also found six Dependabot alerts affecting two transitive packages in
the standalone OAuth example. The exact new CI command,
`npm audit --workspaces=false`, first exited 1 for vulnerable `fast-uri` and
`qs`. The example now declares npm overrides for 3.1.6 and 6.16.0, matching the
workspace's existing security resolutions. Its regenerated lockfile passes
that audit with zero vulnerabilities and installs 211 packages with isolated
`npm ci --ignore-scripts --no-audit --no-fund`. CI audits this lockfile explicitly
because the root Yarn audit does not cover it. Published Invokta 0.9.0 artifact
integrity values remain unchanged in the example lockfile.

The staged tree also passed `yarn release:verify`: all ten public package
tarballs, isolated ESM imports, executable smoke checks, and generated
consumers passed. After adding the audit step, lint and formatting checks
passed, and all nine release-script integration tests remained green.

## Dependency refresh (2026-10-30)

The refresh consolidates Dependabot PRs #96 through #100 and #102 through #116
from the 0.9.0 mainline, whose CI had failed the workspace audit since early
October. Current stable versions within each existing major line were checked
against npm metadata and upstream releases; superseded PR targets were replaced
by their latest patch where one existed.

| Dependency | Updated version | Upstream reference |
| --- | --- | --- |
| `@modelcontextprotocol/sdk` | 1.32.2 | [Release](https://github.com/modelcontextprotocol/typescript-sdk/releases/tag/1.32.2) |
| `zod` | 4.6.7 | [Package](https://www.npmjs.com/package/zod/v/4.6.7) |
| `@clack/prompts` | 1.8.1 | [Package](https://www.npmjs.com/package/@clack/prompts/v/1.8.1) |
| `@biomejs/biome` | 2.5.15 | [Release](https://github.com/biomejs/biome/releases/tag/%40biomejs/biome%402.5.15) |
| `vitest`, `@vitest/coverage-v8` | 4.1.12 | [Release](https://github.com/vitest-dev/vitest/releases/tag/v4.1.12) |
| `@types/node` | 26.6.6 | [Package](https://www.npmjs.com/package/@types/node/v/26.6.6) |
| `@types/oidc-provider` | ^9.12.1 | [Package](https://www.npmjs.com/package/@types/oidc-provider) |
| `astro` | 7.4.4 | [Release](https://github.com/withastro/astro/releases/tag/astro%407.4.4) |
| `actions/setup-node` | 7.1.0 | [Release](https://github.com/actions/setup-node/releases/tag/v7.1.0) |

The MCP SDK review required by ADR 0006 covered the 1.30.1, 1.31.0, 1.32.0,
1.32.1, and 1.32.2 release notes. `LATEST_PROTOCOL_VERSION` remains
`2025-11-25` with the same supported versions, and the package export map is
unchanged for every subpath Invokta imports. Upstream changes include bounded
HTTP request bodies and batches, OAuth credentials bound to their issuer,
opt-in bearer-token audience and tool-argument limits, session-scoped tasks,
and same-origin redirects in HTTP client transports. The client facade already
supplies a fetch that uses `redirect: "manual"` and rejects every 3xx response,
so redirect behavior is unchanged. The SDK version contract test and the
support harness manifest assertion were updated with the pin; the full MCP
conformance, stdio, HTTP, client, and OAuth inspection suites pass.

Generated projects previously pinned Zod 4.4.3, below the 4.6.6 fix for memory
exhaustion on oversized constrained collections. The engine, atomic capability,
and capability-library creator assertions were updated first and failed against
the 4.4.3 pin; after updating the three starters, all 323 focused creator,
installer boundary, SDK contract, and support harness tests passed.

Yarn kept vulnerable transitive versions that still satisfied their ranges, so
their lock entries were regenerated: `proxy-addr` 2.0.8, `body-parser` 2.4.0,
`hono` 4.13.14, `@hono/node-server` 2.1.5, `ip-address` 10.7.5, `vite` 8.3.5,
and `source-map-js` 1.2.2. Vite 8.3.5 requires `nanoid` ^3.3.20, so the
workspace and documentation resolutions move to 3.3.20 with `fast-uri` 3.1.9 and
`qs` 6.17.1; the documentation app also resolves `js-yaml` 4.3.2 and refreshed
`sharp`, `undici`, `smol-toml`, and `postcss-selector-parser`.

`yarn run check` passes on Node.js 24.20.0: 3,189 tests pass with two skips, the
intentional container skip and the deploy write-failure test that skips when run
as root, with 78.99% statement, 74.41% branch, 83.5% function, and 80.7% line
coverage and 19 example gates. `yarn validate` in
`apps/docs` passes 15 tests, zero Astro diagnostics, and 49 built pages. The
root and documentation audits report zero vulnerabilities.

The standalone OAuth example's lockfile, regenerated in an isolated copy, now
also matches its manifest's Zod and Node.js type pins and installs 209 packages
with `npm ci --ignore-scripts --no-audit --no-fund`. Its remaining audit
findings are the 1.30.0 MCP SDK pinned by the published `@invokta/mcp` 0.9.0;
the next release's Invokta packages remove them.

## Release 0.9.1 preparation

The release follows the repository's patch-version policy: it carries the
2026-10-30 security dependency refresh and the private `parallel-search`
example, and adds no published package functionality. It
synchronizes all 10 public versions, exact internal package and example pins,
release assertions, and MCP client identification. This preparation is
metadata-only and uses the documentation/tooling exception to a new RED test;
the generated Zod pin's RED/GREEN evidence is recorded above.

The full repository gate passes with the counts and coverage recorded for the
refresh, and the root audit reports zero vulnerabilities across 300 packages.
A clean clone built after installation, matching CI's order, produced all 10
release tarballs. The same procedure applied to the `v0.9.0` tag reproduced the
registry's `dist.integrity` for all seven Invokta packages in the self-hosted
OAuth example, whose lockfile now uses the 0.9.1 artifacts' SHA-512 values.
With those entries resolved to the local tarballs, isolated `npm ci
--ignore-scripts --no-audit --no-fund` verified every integrity value and
installed 209 packages with MCP SDK 1.32.2. The example's `npm audit` reports
zero vulnerabilities.

`yarn release:pack` passes all 10 package dry-runs. `yarn release:verify` passes
from the staged release tree, including clean tarballs, isolated ESM imports,
all four generated engine profiles, authenticated MCP HTTP, DevTools doctor,
and atomic and capability-library consumers. Publication remains subject to
the release PR CI, the annotated tag's Verify job, and the protected npm
environment. Registry integrity and a clean example `npm ci` must be checked
again after publication.

## Parallel Search client example (#101)

The external contribution adds the private `examples/parallel-search` consumer
of the `@invokta/mcp` HTTP client facade. It was written against 0.9.0 and
merged after release 0.9.1 was prepared. Its stale `@invokta/mcp` 0.9.0 pin no
longer matched the workspace version, so `yarn install --frozen-lockfile`
silently installed the published 0.9.0 package and its 0.9.0 core dependency
under the example instead of linking the workspace. That nested installation
is the RED evidence. After pinning 0.9.1, the example resolves the workspace
packages and no nested copy remains.

Its 17 tests use a local MCP HTTP fixture and cover discovery, dispatch,
anonymous headers, pagination bounds, input validation, tool errors,
cancellation, and client cleanup; none calls the public service. The full
repository gate passes with the counts recorded above.

The first integration CI run failed the documentation contract that requires
every repository example in the public examples catalog, because the
contribution listed the example only in `docs/README.md`. The catalog now lists
it by problem, operational requirement, and under external integrations, and
labels it as a private MCP consumer. `yarn validate` in `apps/docs` then passes
15 tests, zero Astro diagnostics, and 49 built pages. The example adds no
dependencies, so the lockfiles, audits, published package contents, and the
OAuth example's 0.9.1 integrity values are unchanged.

## Release registry wait

The first 0.9.1 publish job published `@invokta/core` with provenance, then
failed while npm reported the package as still being processed: the script
checked the registry 12 times at 5-second intervals, about one minute in total.
The core package became readable with the expected `gitHead` and `latest`
dist-tag minutes later; the other nine packages remained unpublished. Release
0.9.0 had also needed a second workflow attempt.

Two new release-script integration tests simulate npm processing with a stub
registry and an instant `sleep` stub. Both failed against the previous script,
which gave up after 55 seconds of waits. The script now waits up to 600 seconds
per registry field with intervals of 5, 10, 20, and then 30 seconds, logging
each wait; all 11 release-script tests pass. The publish job timeout rises to
60 minutes so ten sequential publications fit those waits. The tagged 0.9.1
workflow still runs the previous script and is recovered by rerunning it as
`RELEASING.md` describes.

## Declared domain errors (ADR 0045)

Before the implementation, 49 of the 55 new tests in
`packages/core/test/domain-errors.test.ts` failed; the 6 that passed assert
outcomes the previous runtime already produced, such as `EXECUTION_FAILED` for
look-alike errors and no `errors` entry in a description. The new MCP stdio test
received the generic `EXECUTION_FAILED` text until the adapter allowed
`DOMAIN_ERROR`, and the support example's direct, CLI, MCP stdio, and MCP HTTP
tests failed until it declared `TICKET_NOT_FOUND`. The CLI needed no change: its
new test passed once the core published the error, because the adapter already
serializes `publicDetails`.

The core tests cover publication with transformed and frozen details, retry
hints, every fail-closed path (undeclared code, missing, unexpected, or invalid
details, a throwing validator, a non-object result, look-alike, prototype-forged,
proxied, and mutated errors, a forged `DOMAIN_ERROR`, a nested invocation's
domain error, and an access-rule `CapabilityError`), cancellation precedence,
the capability timeout during details validation, `describe` snapshots, and the
construction limits. Two tests added in review pin that a `CapabilityError`
thrown by the input or output validator is normalized as `INPUT_INVALID` or
`OUTPUT_INVALID`. Public type tests prove that typed `CapabilityError`
arguments reject undeclared codes and missing or mistyped details, that a second
type argument narrows `code`, and that typed errors stay assignable to the plain
`CapabilityError` type, which review found failing before the `Code` parameter.
On the development container (Node.js 22.23), `yarn run check` passed 3,267
tests with two skipped and all 19 example gates, and `yarn validate` in
`apps/docs` passed its 15 contract tests, zero Astro diagnostics, and the
49-page build.

## Release 0.10.0 preparation

The release follows the repository's pre-1.0 minor-version policy in the
[stability policy](./stability-policy.md): it carries the ten changes accepted
in ADRs 0042 through 0051, and the changelog lists their breaking changes under
`Changed`. It synchronizes all 13 public versions, including the first versions
of `@invokta/http`, `@invokta/auth-jwt`, and `@invokta/otel`, every exact
internal package and example pin, release assertions, MCP client
identification, and the OpenTelemetry instrumentation scope version, which the
existing default-provider test compares with the package manifest. The
preparation changes metadata, documentation, and workflow configuration only,
so it uses the documentation/tooling exception to a new RED test; each
feature's RED/GREEN evidence remains with its pull request and, for ADR 0045,
above.

All gates ran in a fresh worktree of `f8789da` with the release changes staged,
on the development container's Node.js 22.23.4, npm 10.9.9, and Yarn 1.22.22.
Both frozen-lockfile installs passed. `yarn run check` passed 4,033 of 4,035
tests in 245 files with the two root-container skips, the coverage above, and
19 example gates. The root audit reports zero vulnerabilities across 305
packages and the documentation audit zero across 569. `yarn validate` passed 16
tests, zero Astro diagnostics, and 59 built pages. `git diff --cached --check`
is clean and `yarn release:pack` passes all 13 package dry-runs.

`yarn release:verify` failed with npm 10.9.9 when a generated engine profile
installed its local tarballs: npm reported `Cannot read properties of null
(reading 'edgesOut')` from Arborist's peer-set resolution. The verifier fails
identically, on its 0.9.1 tarballs, in an unchanged worktree of `f8789da`,
whose CI Verify job passed it on Node.js 24.20.0 with npm 11.19.0. With npm
11.19.0 first on `PATH`, the verifier passes for the staged 0.10.0 tree:
clean tarballs for all 13 packages, isolated ESM imports of every public entry
point, the four generated engine profiles with their DevTools doctor checks,
authenticated MCP HTTP, and the atomic and capability-library consumers. No
packed consumer resolved an `@invokta/*` package from the registry.

The self-hosted OAuth example imports only the core, CLI, MCP, and installer
engine entry points, so it needs none of the new packages. A clean throwaway
worktree of `f8789da` with only the version synchronization applied was
installed with the frozen lockfile, then built, and packed all 13 tarballs with
regular file modes. The same procedure applied to the `v0.9.1` tag reproduced
the registry's `dist.integrity` for `@invokta/core` and `@invokta/cli` and the
example's seven locked 0.9.1 values. The example's lockfile now uses the 0.10.0
artifacts' SHA-512 values for its seven Invokta entries, whose dependency pins
moved with them; its other 246 entries are unchanged. Tarballs packed from the
gate worktree after the full gate differed only for `@invokta/tooling` and
`@invokta/devtools`, by an executable mode on `dist/cli.js` with identical
contents, so the lockfile uses the clean-checkout values, which follow the
publish job's install-then-build order.

Isolated `npm ci --ignore-scripts --no-audit --no-fund` with an empty npm cache
cannot resolve the unpublished 0.10.0 tarballs from the registry and fails with
`E404`. With the seven entries resolved to the local tarballs and an empty
cache, it verified every integrity value and installed 209 packages; a copy
with one altered value failed with `EINTEGRITY`. A first run with the default
cache had succeeded only because `npm pack` stores packed tarballs under their
integrity, so it is not registry evidence. The example's `npm audit` reports
zero vulnerabilities.

Before tagging, the registry serves 0.9.1 only for `@invokta/core` and
`@invokta/cli`. The second attempt of the `v0.9.1` publish job also stopped,
after `@invokta/cli`, so the other eight existing packages keep 0.9.0 as
`latest` and no `v0.9.1` GitHub Release exists. `@invokta/http`,
`@invokta/auth-jwt`, and `@invokta/otel` return `E404`, and the preflight
stops at a name without a readable `latest` dist-tag. The npm CLI
documentation for `npm trust` requires a package to exist before a trusted
publisher can be configured, and npm's trusted publishing guide, read from its
source repository because `docs.npmjs.com` was not reachable from this
environment, starts from the package settings page. One of the two page
variants that source currently contains also lets an unvalidated configuration
expire after 2 days. `RELEASING.md` therefore documents a `0.0.0` placeholder
bootstrap for each new package and asks for the tag promptly after it. The publish job timeout rises from
60 to 150 minutes so each of the 13 publications can use its full 10-minute
registry wait.

Publication remains subject to the release PR CI, the new packages' bootstrap
and trusted publishers, the annotated tag's Verify job, and the protected npm
environment. Registry integrity and a clean example `npm ci` must be checked
again after publication.

## Release 0.10.0 re-preparation (2026-11-18)

No `v0.10.0` tag was created after the preparation above, so 0.10.0 is still
the next release and now also carries the changes merged since: the gateway
package and per-caller visibility accepted in ADRs 0052 through 0054 (#137),
and the dependency updates from #120, #121, #122, and #138 through #142. The
`yaml` 2.9.1 update from #123 is applied with the two exact-pin assertions that
kept its Verify job red. Every public package, `@invokta/gateway` included,
already carried version 0.10.0 and exact 0.10.0 internal pins, so this run
changes no version. It moves the gateway notes from Unreleased into the 0.10.0
changelog entry, dates that entry, and corrects the statements the merged
changes made stale: the `jose` 6.2.15 pin of `@invokta/auth-jwt` in the
changelog and its documentation page, and the package count in `RELEASING.md`.
The publish job timeout rises from 150 to 160 minutes so each of the 14
publications can use its full 10-minute registry wait. The run changes
metadata, documentation, workflow configuration, and a lockfile only, so it
uses the documentation/tooling exception to a new RED test.

The gates ran on the development container's Node.js 24.22.3, npm 11.19.1, and
Yarn 1.22.22, with the release changes staged. The frozen-lockfile installs
passed, and `yarn run check`, `yarn validate`, and the audits produced the
totals under [Current delivery gates](#current-delivery-gates). The Windows
archive-path test passes, `yarn release:pack` passes all 14 package dry-runs,
and `yarn release:verify` passes for all 14 packages with the same consumers
as before. No packed consumer resolved an `@invokta/*` package from the
registry. `git diff --cached --check` is clean.

On 2026-11-17 the three audits started to report GHSA-fc5q-39xc-vjpf against
every published `picomatch` version, without a patched release, through
Vitest, Vite, and the documentation toolchain. With the `hono` and
`@hono/node-server` updates merged it was the only remaining finding. The
GitHub Advisory Database withdrew the advisory on 2026-11-18, before these
gates ran, so the zero-vulnerability results above needed no exception and the
audit commands are unchanged.

A clean throwaway worktree of the `yaml` update commit was installed with the
frozen lockfile, then built, and packed all 14 tarballs. The procedure
reproduced the five SHA-512 values the example already locked for
`@invokta/core`, `@invokta/cli`, `@invokta/tooling`, `@invokta/deploy`, and
`@invokta/devtools`, whose contents did not change. The example's lockfile now
uses the new values for `@invokta/mcp`, which gained the visibility option, and
`@invokta/installer`, which pins `yaml` 2.9.1. It also follows the merged
manifest ranges: `jose` 6.2.15 and `cookies` 0.9.1 stay on the versions the
workspace lockfile resolves and tests, and `oidc-provider` 9.15.0 with
`koa` 3.3.0, `pg` 8.23.1 with its three updated `pg-*` packages, and `yaml`
2.9.1 are the registry's entries. `npm install --package-lock-only` leaves the
result unchanged; the other 243 entries are untouched.

Isolated `npm ci --ignore-scripts --no-audit --no-fund` with the seven Invokta
entries resolved to the local tarballs and an empty cache verified every
integrity value and installed 209 packages; a copy with one altered value
failed with `EINTEGRITY`.

The registry still serves 0.9.1 only for `@invokta/core` and `@invokta/cli`
and 0.9.0 for the other eight existing packages. `@invokta/http`,
`@invokta/auth-jwt`, `@invokta/otel`, and `@invokta/gateway` return `E404`, so
each needs the `0.0.0` placeholder bootstrap and trusted publisher from
`RELEASING.md` before the tag. Publication remains subject to the release PR
CI, that bootstrap, the annotated tag's Verify job, and the protected npm
environment. Registry integrity and a clean example `npm ci` must be checked
again after publication.

## Release 0.10.1 preparation (2026-12-08)

0.10.1 is a patch release with no public API change. Since 0.10.0 the
published packages changed in three dependencies: `create-invokta-engine`
moves its exact `tar` pin from 7.5.22 to 8.1.4 (#170), `@invokta/auth-jwt`
pins `jose` 6.2.19, and `@invokta/installer` uses `@clack/prompts` 1.9.0
(#157). The `tar` move closes every advisory published against `tar` 7 since
2026-12-02, which have no fix on the 7.x line. `tar` 8 replaced the
event-emitting parser, so the example archive pre-scan now pushes the gunzipped
archive through the pull-based parser and still rejects raw header paths that
fail the path checks, entries `tar` would ignore, and entry types outside the
allowed set. The Windows archive-path step sets
`INVOKTA_TEST_ARCHIVE_PLATFORM=win32`, which passes `platform: "win32"` to
both the pre-scan parser and the extractor, because `tar` 8 dropped the
`TESTING_TAR_FAKE_PLATFORM` switch. Removing the raw header path check makes
exactly the two Windows alias tests fail under that setting.

This run moves all 14 packages, their exact internal pins, the example
manifests, `CLIENT_VERSION` in `@invokta/mcp`, `INSTRUMENTATION_VERSION` in
`@invokta/otel`, and the assertions that pin them from 0.10.0 to 0.10.1. It
dates the changelog entry and records the `jose` 6.2.19 pin on the
`@invokta/auth-jwt` reference page. It changes metadata, documentation, and a
lockfile only, so it uses the documentation/tooling exception to a new RED
test; the `tar` port carried its own tests in #170.

The gates ran on Node.js 24.20.0, npm 11.19.0, and Yarn 1.22.22, with the
release changes staged. The frozen-lockfile installs passed. `yarn run check`
passed 274 test files with 4,256 tests and 2 skipped, the Windows
archive-path test passed its 31 tests, and `yarn validate` in `apps/docs`
passed. The root, documentation, and example audits report zero
vulnerabilities. `yarn release:pack` passes all 14 package dry-runs and
`yarn release:verify` passes for all 14 packages. `git diff --cached --check`
is clean.

The example's standalone lockfile locked SHA-512 values for `@invokta/mcp`
and `@invokta/devtools` 0.10.0 that differed from the registry's, so an
isolated `npm ci` of the example failed with `EINTEGRITY` before #170
replaced them with the registry values. For 0.10.1 a clean clone was installed
with the frozen lockfile, built, and packed; the same procedure on the
`v0.10.0` tag reproduced the registry's SHA-512 for all seven packages the
example uses. The lockfile now carries the 0.10.1 values for those seven
packages and the `@clack/core` 1.6.0, `@clack/prompts` 1.9.0, and `sisteransi`
2.0.1 entries the installer now needs; every other entry is untouched.
Isolated `npm ci --ignore-scripts --no-audit --no-fund` with the seven Invokta
entries resolved to the local tarballs and an empty cache verified every
integrity value and installed 203 packages; a copy with one altered value
failed with `EINTEGRITY`.

Publication remains subject to the release PR CI, the annotated tag's Verify
job, and the protected npm environment. Registry integrity and a clean example
`npm ci` must be checked again after publication.

## MCP SDK v2 migration (2026-12-01)

ADR 0056 replaces `@modelcontextprotocol/sdk` 1.32.2 with
`@modelcontextprotocol/server`, `@modelcontextprotocol/client`, and
`@modelcontextprotocol/core` 2.4.0 in `@invokta/mcp`. The review covered the
v2 migration guide and the 2.x release notes: the split packages, string
method names in `setRequestHandler`, `ProtocolError` and `SdkError` in place of
`McpError`, the per-request `ctx.mcpReq` context, the era-aware
`createMcpHandler` and `serveStdio` entries, issuer-bound OAuth client
information, and the export-condition shims for Web runtimes.
`LATEST_PROTOCOL_VERSION` remains `2025-11-25`; `2026-07-28` is reached through
the modern era.

The existing MCP suites pass unchanged in behavior, with two recorded
differences: an unknown `MCP-Protocol-Version` is answered by the modern
validation with `-32602`, and the web portability simulation resolves the
`workerd` condition. New tests serve `2026-07-28` and `2025-11-25` clients
from the same HTTP handler and stdio adapter, including progress and the falsy
request IDs `0` and `""`. The examples keep the 1.32.2 SDK as clients.

## Skills over MCP (2026-12-01)

ADR 0057 serves agent skills with the official SDK's
`io.modelcontextprotocol/skills` extension (SEP-2640) from
`@modelcontextprotocol/server/ext/skills` 2.4.0, the same pinned SDK as ADR
0056. The review covered the extension's catalog rules (folder name equals the
frontmatter `name`, 512 files and 16 MiB per skill, symlinks skipped), the
digest check on every file read, and the experimental status of its server
wiring, which stays behind the opaque `McpSkills` handle.

New tests list, get, read, and verify skills with the SDK's `SkillsClient`
over HTTP on `2026-07-28` and over stdio from a folder, read a skill file as a
resource from a `2025-11-25` client, check that an unauthenticated
`skills/list` is refused with 401, and cover invalid options, strict loading,
warnings, and symlinked files. The web portability simulation serves a skill
from `@invokta/mcp/web` under the `workerd` condition.

The `support-engine` example's MCP stdio entrypoint serves its `triage-ticket`
skill to a `2026-07-28` `SkillsClient`, which verifies both files beside the
unchanged `support_classify-ticket` tool.

## Release 0.11.0 preparation (2026-12-09)

0.11.0 is a minor release. Since 0.10.1, `@invokta/mcp` moved from
`@modelcontextprotocol/sdk` 1.32.2 to the SDK 2.4.0 `server`, `client`, and
`core` packages, serves MCP revision `2026-07-28` beside `2025-11-25`, accepts
the RFC 9207 `iss` callback parameter, and serves skills over MCP (#160,
ADR 0056 and ADR 0057). The migration and the skills work carried their own
tests in #160; the "MCP SDK v2 migration" and "Skills over MCP" sections above
record them.

This run moves all 14 packages, their exact internal pins, the example
manifests, `CLIENT_VERSION` in `@invokta/mcp`, `INSTRUMENTATION_VERSION` in
`@invokta/otel`, and the assertions that pin them from 0.10.1 to 0.11.0, and
dates the changelog entry. It changes metadata, documentation, and a lockfile
only, so it uses the documentation/tooling exception to a new RED test.

The gates ran on Node.js 24.22.3, npm 11.19.1, and Yarn 1.22.22. The
frozen-lockfile installs passed. `yarn run check` passed 276 test files with
4,290 tests and 2 skipped, the Windows archive-path test passed its 31 tests,
and `yarn validate` in `apps/docs` passed. The root, documentation, and
example audits report zero vulnerabilities. `yarn release:pack` passes all 14
package dry-runs and `yarn release:verify` passes for all 14 packages.
`git diff --check` is clean.

The self-hosted OAuth example's standalone lockfile was regenerated for
0.11.0. A clean clone of the release commit was installed with the frozen
lockfile, built, and packed with `npm pack`, the same procedure that
reproduced the registry's SHA-512 values for 0.10.0. npm resolved the example
against those seven tarballs, and the lockfile now carries their 0.11.0
SHA-512 values with registry URLs. Because `@invokta/mcp` no longer depends on
`@modelcontextprotocol/sdk`, the lockfile drops that package and the Express,
Hono, and Ajv trees it pulled in, and adds the `@modelcontextprotocol`
`client`, `core`, and `server` 2.4.0 entries; every other entry is untouched.
Isolated `npm ci --ignore-scripts --no-audit --no-fund` with the seven Invokta
entries resolved to the local tarballs and an empty cache verified every
integrity value and installed 144 packages with zero audit findings; a copy
with one altered value failed with `EINTEGRITY`.

Publication remains subject to the release PR CI, the annotated tag's Verify
job, and the protected npm environment. Registry integrity and a clean example
`npm ci` must be checked again after publication.

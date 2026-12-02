/**
 * Skills over MCP (SEP-2640, ADR 0057). An engine may publish a catalog of
 * agent skills — folders with a `SKILL.md` and supporting files — next to its
 * tools. The official SDK serves them as `skill://` resources with
 * `skills/list`, `skills/get`, and `resources/directory/read`; the SDK catalog
 * stays private to this package behind the opaque {@linkcode McpSkills} handle.
 *
 * This module imports no Node.js built-in module, so the portable
 * `@invokta/mcp/web` entry can serve skills too.
 */
import type { McpServer } from "@modelcontextprotocol/server";
import {
  memorySkillFiles,
  type SkillCatalog,
  SkillCatalogError,
  type SkillCatalogOptions,
  type SkillFiles,
  SkillsExtension,
} from "@modelcontextprotocol/server/ext/skills";

/** A problem found while loading a skill catalog. `path` names the file or folder. */
export interface McpSkillWarning {
  readonly path: string;
  readonly message: string;
}

export interface McpSkillsOptions {
  /**
   * An organisational URI segment: `"acme"` serves `skill://acme/<skill>/…`.
   * One or more lowercase ASCII letters, digits, or hyphens per `/`-separated
   * segment.
   */
  readonly prefix?: string;
  /**
   * Fail the load instead of skipping a skill that breaks a rule of the
   * specification (a missing or invalid `SKILL.md` frontmatter, a name that
   * differs from its folder, a file over the publication limits). Defaults to
   * `false`, which skips that skill and reports a warning.
   */
  readonly strict?: boolean;
  /**
   * Receives every warning. Defaults to ignoring them; a caller that wants
   * them on stderr passes `(warning) => console.warn(warning)`.
   */
  readonly onWarning?: (warning: McpSkillWarning) => void;
}

/** One published skill as clients list it. */
export interface McpSkillSummary {
  /** The `skill://` URI of the skill's `SKILL.md`. */
  readonly uri: string;
  readonly name: string;
  readonly description: string;
  /** Number of files the skill publishes, `SKILL.md` included. */
  readonly fileCount: number;
}

declare const mcpSkillsBrand: unique symbol;

/**
 * A loaded, immutable skill catalog that `serveMcpStdio`, `serveMcpHttp`, and
 * `createMcpHttpHandler` accept as `skills`. One catalog can be shared by any
 * number of servers. Create it with `createMcpSkills` or, on Node.js,
 * `loadMcpSkills`.
 */
export interface McpSkills {
  readonly skills: readonly McpSkillSummary[];
  /** Type-level only: a plain object is not a catalog. */
  readonly [mcpSkillsBrand]: true;
}

/** Thrown when a skill catalog cannot be loaded. */
export class McpSkillsError extends Error {
  readonly problems: readonly McpSkillWarning[];

  constructor(message: string, problems: readonly McpSkillWarning[] = []) {
    super(message);
    this.name = "McpSkillsError";
    this.problems = Object.freeze(
      problems.map((problem) =>
        Object.freeze({ path: problem.path, message: problem.message }),
      ),
    );
  }
}

const catalogs = new WeakMap<McpSkills, SkillCatalog>();

const PREFIX_SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;

function snapshotOptions(value: unknown): SkillCatalogOptions {
  if (value === undefined) return {};
  if (typeof value !== "object" || value === null) {
    throw new TypeError("skills options must be an object.");
  }
  const { prefix, strict, onWarning } = value as McpSkillsOptions;
  if (prefix !== undefined) {
    if (
      typeof prefix !== "string" ||
      prefix.length > 128 ||
      !prefix.split("/").every((segment) => PREFIX_SEGMENT.test(segment))
    ) {
      throw new TypeError(
        "skills prefix must be lowercase ASCII letters, digits, or hyphens, in '/'-separated segments.",
      );
    }
  }
  if (strict !== undefined && typeof strict !== "boolean") {
    throw new TypeError("skills strict must be a boolean.");
  }
  if (onWarning !== undefined && typeof onWarning !== "function") {
    throw new TypeError("skills onWarning must be a function.");
  }
  return {
    ...(prefix === undefined ? {} : { prefix }),
    ...(strict === undefined ? {} : { strict }),
    // Warnings never reach stderr unless the caller routes them there.
    onWarning: (warning) => {
      try {
        onWarning?.({ path: warning.path, message: warning.message });
      } catch {
        // A failing observer never changes what is served.
      }
    },
  };
}

function summarize(catalog: SkillCatalog): McpSkills {
  const skills = Object.freeze(
    catalog.entries.map((entry) =>
      Object.freeze({
        uri: entry.uri,
        name: String(entry.frontmatter.name),
        description: String(entry.frontmatter.description),
        fileCount: entry.resources?.length ?? 0,
      }),
    ),
  );
  const handle = Object.freeze({ skills }) as unknown as McpSkills;
  catalogs.set(handle, catalog);
  return handle;
}

/** Builds a catalog through an SDK storage adapter. */
export async function loadSkillCatalog(
  files: SkillFiles,
  options: unknown,
): Promise<McpSkills> {
  const catalogOptions = snapshotOptions(options);
  try {
    return summarize(await SkillsExtension.load(files, catalogOptions));
  } catch (cause) {
    if (cause instanceof TypeError) throw cause;
    if (SkillCatalogError.isInstance(cause)) {
      throw new McpSkillsError(
        "The skill catalog could not be loaded.",
        cause.problems,
      );
    }
    throw new McpSkillsError("The skill catalog could not be loaded.");
  }
}

/**
 * Loads a skill catalog from in-memory files. Keys are `/`-separated paths
 * relative to the catalog root, such as `refund-policy/SKILL.md` and
 * `refund-policy/references/limits.md`; values are text or bytes. Every skill
 * is a top-level folder with a `SKILL.md` whose frontmatter `name` equals the
 * folder name and whose `description` says when to use it.
 */
export function createMcpSkills(
  files: Readonly<Record<string, string | Uint8Array>>,
  options?: McpSkillsOptions,
): Promise<McpSkills> {
  if (typeof files !== "object" || files === null || Array.isArray(files)) {
    return Promise.reject(
      new TypeError("skill files must be a record of paths to contents."),
    );
  }
  const snapshot: Record<string, string | Uint8Array> = {};
  for (const [path, content] of Object.entries(files)) {
    if (typeof content === "string") snapshot[path] = content;
    else if (content instanceof Uint8Array) snapshot[path] = content.slice();
    else {
      return Promise.reject(
        new TypeError(`skill file ${path} must be a string or a Uint8Array.`),
      );
    }
  }
  return loadSkillCatalog(memorySkillFiles(snapshot), options);
}

/** Validates an optional `skills` adapter option. */
export function snapshotSkills(value: unknown): SkillCatalog | undefined {
  if (value === undefined) return undefined;
  const catalog =
    typeof value === "object" && value !== null
      ? catalogs.get(value as McpSkills)
      : undefined;
  if (catalog === undefined) {
    throw new TypeError(
      "skills must be a catalog created by createMcpSkills or loadMcpSkills.",
    );
  }
  return catalog;
}

/** Serves a catalog on one protocol server before it connects. */
export function attachSkills(
  server: McpServer,
  catalog: SkillCatalog | undefined,
): void {
  catalog?.attach(server);
}

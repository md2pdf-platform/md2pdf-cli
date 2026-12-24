/**
 * Input resolution: positional CLI arguments to markdown sources.
 *
 * Port of the reference Rust CLI's `input.rs`. Each argument is one of:
 *
 * - `-` — read stdin once (repeated `-` is a per-input failure);
 * - a path to a file — read directly;
 * - a glob pattern (contains `*`, `?` or `[`) — expanded via tinyglobby,
 *   directories skipped;
 * - anything else — a per-input failure, never fatal to the batch.
 *
 * All sources are capped at `--max-input-size` and must be valid UTF-8;
 * a leading BOM is stripped. Failures are collected, not fatal: they
 * contribute to the batch exit code (partial/total failure).
 */

import { readFile, stat } from 'node:fs/promises';
import { basename, dirname, relative, resolve, sep } from 'node:path';
import { glob } from 'tinyglobby';

/** A successfully resolved markdown input. */
export interface InputSource {
  /** Display name for diagnostics (the path as typed, or `<stdin>`). */
  name: string;
  /** Base name for derived output filenames (`report` for `a/report.md`). */
  stem: string;
  /** Filesystem path when the source is a real file; undefined for stdin. */
  path?: string;
  /**
   * Directory that relative asset references resolve against and
   * beside-input outputs default to (the input's parent, or the cwd).
   */
  baseDir: string;
  /** Decoded markdown text (UTF-8, BOM stripped). */
  markdown: string;
}

/** Whether the source came from stdin (no filesystem location). */
export function isStdin(source: InputSource): boolean {
  return source.path === undefined;
}

/** A positional argument or glob expansion that produced no input. */
export interface InputFailure {
  /** The argument or path that failed. */
  label: string;
  /** Human-readable reason. */
  reason: string;
  /**
   * True when the failure is a usage error (documented contract: an
   * empty glob is exit 4, not a batch failure). Only set when every
   * failure in a run is usage-classified and no sources resolved.
   */
  usage?: boolean;
}

/** Outcome of resolving all positional arguments. */
export interface ResolvedInputs {
  sources: InputSource[];
  failures: InputFailure[];
}

/** Injectable dependencies for tests. */
export interface ResolveDeps {
  /** Reads stdin to end-of-file; invoked at most once. */
  readStdin?: () => Promise<Uint8Array>;
  /** Working directory for relative paths and globs. */
  cwd?: string;
}

/** Default stdin reader: consume fd 0 to EOF. */
async function readStdinDefault(): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

/**
 * Resolves `args` into sources and failures. An empty `args` list reads
 * stdin, matching the "no input = stdin" contract.
 *
 * @param args positional INPUT arguments.
 * @param maxBytes `--max-input-size` cap in bytes.
 * @param deps injectable stdin/cwd for tests.
 * @returns resolved sources plus per-input failures.
 */
export async function resolveInputs(
  args: string[],
  maxBytes: number,
  deps: ResolveDeps = {},
): Promise<ResolvedInputs> {
  const cwd = deps.cwd ?? process.cwd();
  const readStdin = deps.readStdin ?? readStdinDefault;
  const out: ResolvedInputs = { sources: [], failures: [] };
  let stdinUsed = false;

  const pushStdin = async (): Promise<void> => {
    if (stdinUsed) {
      out.failures.push({
        label: '-',
        reason: 'stdin already consumed by an earlier \'-\'',
      });
      return;
    }
    stdinUsed = true;
    try {
      const bytes = await readStdin();
      decodeInto(out, bytes, '<stdin>', undefined, maxBytes, cwd);
    } catch (error) {
      out.failures.push({
        label: '-',
        reason: `cannot read stdin: ${errorMessage(error)}`,
      });
    }
  };

  if (args.length === 0) {
    await pushStdin();
    return out;
  }

  for (const arg of args) {
    if (arg === '-') {
      await pushStdin();
      continue;
    }
    if (hasGlobMagic(arg)) {
      await expandGlob(arg, out, maxBytes, cwd);
      continue;
    }
    await resolvePath(arg, arg, out, maxBytes, cwd);
  }
  return out;
}

/** Returns true when `arg` contains glob metacharacters. */
function hasGlobMagic(arg: string): boolean {
  return arg.includes('*') || arg.includes('?') || arg.includes('[');
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Expands one glob argument into file inputs. Windows path separators are
 * normalized to `/` because glob engines treat `\` as an escape.
 */
async function expandGlob(
  pattern: string,
  out: ResolvedInputs,
  maxBytes: number,
  cwd: string,
): Promise<void> {
  const normalized =
    process.platform === 'win32' ? pattern.replaceAll('\\', '/') : pattern;
  let matches: string[];
  try {
    // absolute: true — relative results for patterns outside cwd come
    // back as unusable "../../.." escapes on Windows.
    matches = await glob(normalized, {
      cwd,
      onlyFiles: true,
      absolute: true,
      expandDirectories: false,
    });
  } catch (error) {
    out.failures.push({
      label: pattern,
      reason: `invalid glob pattern: ${errorMessage(error)}`,
    });
    return;
  }
  matches.sort();
  if (matches.length === 0) {
    out.failures.push({
      label: pattern,
      reason: 'glob pattern matched no files',
      usage: true,
    });
    return;
  }
  for (const fsPath of matches) {
    // Display label: cwd-relative when possible, absolute otherwise.
    const rel = relative(cwd, fsPath);
    const escapes = rel === '..' || rel.startsWith(`..${sep}`);
    const label = rel.length > 0 && !escapes ? rel : fsPath;
    await resolvePath(fsPath, label, out, maxBytes, cwd);
  }
}

/** Resolves one explicit filesystem path. */
async function resolvePath(
  fsPath: string,
  label: string,
  out: ResolvedInputs,
  maxBytes: number,
  cwd: string,
): Promise<void> {
  let info;
  try {
    info = await stat(fsPath);
  } catch (error) {
    out.failures.push({
      label,
      reason: `cannot access ${label}: ${errorMessage(error)}`,
    });
    return;
  }
  if (info.isDirectory()) {
    out.failures.push({
      label,
      reason: `${label} is a directory, not a markdown file`,
    });
    return;
  }
  if (!info.isFile()) {
    out.failures.push({
      label,
      reason: `${label} is not a regular file`,
    });
    return;
  }
  if (info.size > maxBytes) {
    out.failures.push({
      label,
      reason: `${label} exceeds --max-input-size (${info.size} > ${maxBytes} bytes)`,
    });
    return;
  }
  try {
    const bytes = await readFile(fsPath);
    decodeInto(out, bytes, label, fsPath, maxBytes, cwd);
  } catch (error) {
    out.failures.push({
      label,
      reason: `cannot read ${label}: ${errorMessage(error)}`,
    });
  }
}

const UTF8_STRICT = new TextDecoder('utf-8', { fatal: true });

/**
 * Decodes `bytes` into a source pushed onto `sources`, or records a
 * failure. `path` is undefined for stdin.
 */
function decodeInto(
  out: ResolvedInputs,
  bytes: Uint8Array,
  label: string,
  path: string | undefined,
  maxBytes: number,
  cwd: string,
): void {
  if (bytes.length > maxBytes) {
    out.failures.push({
      label,
      reason: `input exceeds --max-input-size (${maxBytes} bytes)`,
    });
    return;
  }
  let text: string;
  try {
    text = UTF8_STRICT.decode(bytes);
  } catch {
    out.failures.push({
      label,
      reason: 'input is not valid UTF-8',
    });
    return;
  }
  const markdown = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;

  let stem = 'stdin';
  let baseDir = cwd;
  if (path !== undefined) {
    const file = basename(path);
    const dot = file.lastIndexOf('.');
    const candidate = dot > 0 ? file.slice(0, dot) : file;
    stem = candidate || 'document';
    const parent = dirname(path);
    // baseDir must be absolute: it feeds file:// base URLs and
    // beside-input output paths.
    baseDir = parent && parent !== '.' ? resolve(cwd, parent) : cwd;
  }

  out.sources.push({ name: label, stem, path, baseDir, markdown });
}

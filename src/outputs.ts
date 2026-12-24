/**
 * Output planning and writing.
 *
 * Port of the reference Rust CLI's `output.rs`. Planning turns resolved
 * inputs plus `-t`/`-o` into concrete targets:
 *
 * - `-o -` — stdout, only for a single input and a single format;
 * - `-o <path>` — a file for single input + single format, otherwise a
 *   directory (created if missing);
 * - no `-o` — beside each input file (`<stem>.<ext>`); stdin defaults to
 *   stdout for a single format and is an error for `--to both`.
 *
 * Before any rendering, every planned path is checked for collisions
 * (two inputs mapping to one output), pre-existing files (refused
 * without `--force`), and self-overwrite (an output equal to its own
 * input is always refused). Blocked outputs are reported as errors and
 * skipped, never silently dropped.
 *
 * Writes are atomic: bytes go to a sibling temp file which is then
 * renamed over the target, so a crash never leaves a truncated output.
 */

import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { OutputFormat } from './config';
import { isStdin, type InputSource } from './inputs';

/** Where one rendered payload lands. */
export type Target =
  | { kind: 'file'; path: string }
  | { kind: 'stdout' };

/** One planned output: which input, which format, where it lands. */
export interface PlannedOutput {
  /** Index into the resolved sources slice. */
  input: number;
  format: OutputFormat;
  target: Target;
  /** Reason this output is refused; set means skip rendering it. */
  blocked?: string;
}

/** Why planning failed before any conversion started. */
export type PlanError =
  | { kind: 'usage'; message: string }
  | { kind: 'io'; message: string };

function usage(message: string): PlanError {
  return { kind: 'usage', message };
}

function io(message: string): PlanError {
  return { kind: 'io', message };
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

/** File extension used for derived output names. */
function extension(format: OutputFormat): string {
  return format;
}

/**
 * Computes every `(input, format) -> target` mapping and applies the
 * collision/existence/self-overwrite policy.
 *
 * @param sources resolved inputs.
 * @param formats formats to produce, in `--to` order.
 * @param output raw `-o/--output` value.
 * @param force `--force` flag.
 * @returns planned outputs, or a usage/IO plan error.
 */
export async function planOutputs(
  sources: InputSource[],
  formats: OutputFormat[],
  output: string | undefined,
  force: boolean,
): Promise<PlannedOutput[] | PlanError> {
  const single = sources.length === 1 && formats.length === 1;

  // `-o -` is the only stdout route: payload bytes and nothing else.
  if (output === '-') {
    if (formats.length !== 1) {
      return usage(
        '--to both cannot write to stdout; pass -o <directory>',
      );
    }
    if (sources.length > 1) {
      return usage("'-o -' requires exactly one input");
    }
    return stdoutPlan(sources, formats[0]);
  }

  // Resolve the -o argument into a mode, or derive beside-input paths.
  type Mode =
    | { kind: 'file'; path: string }
    | { kind: 'dir'; dir: string; perInput: boolean };

  let mode: Mode;
  if (output !== undefined) {
    if ((await pathExists(output)) && (await isDirectory(output))) {
      mode = { kind: 'dir', dir: output, perInput: false };
    } else if (await pathExists(output)) {
      if (!single) {
        return usage(
          `output path ${output} is an existing file; ` +
            'multiple inputs/formats require a directory',
        );
      }
      mode = { kind: 'file', path: output };
    } else if (single) {
      mode = { kind: 'file', path: output };
    } else {
      mode = { kind: 'dir', dir: output, perInput: false };
    }
  } else {
    if (sources.some(isStdin)) {
      if (single) {
        // stdin -> stdout is handled above only for `-o -`; without -o,
        // single stdin also goes to stdout.
        return stdoutPlan(sources, formats[0]);
      }
      return usage(
        'stdin input requires a single format; ' +
          'use -o <directory> for --to both or batched inputs',
      );
    }
    mode = { kind: 'dir', dir: '', perInput: true };
  }

  // Materialize concrete paths.
  const planned: PlannedOutput[] = [];
  if (mode.kind === 'file') {
    const parent = dirname(mode.path);
    if (parent && !(await pathExists(parent))) {
      try {
        await mkdir(parent, { recursive: true });
      } catch (error) {
        return io(
          `cannot create output directory ${parent}: ${errorMessage(error)}`,
        );
      }
    }
    planned.push({
      input: 0,
      format: formats[0],
      target: { kind: 'file', path: mode.path },
    });
  } else {
    if (!mode.perInput && !(await pathExists(mode.dir))) {
      try {
        await mkdir(mode.dir, { recursive: true });
      } catch (error) {
        return io(
          `cannot create output directory ${mode.dir}: ${errorMessage(error)}`,
        );
      }
    }
    for (const [i, src] of sources.entries()) {
      for (const format of formats) {
        const base = mode.perInput
          ? join(src.baseDir, src.stem)
          : join(mode.dir, src.stem);
        planned.push({
          input: i,
          format,
          target: { kind: 'file', path: `${base}.${extension(format)}` },
        });
      }
    }
  }

  await applyBlockingPolicy(planned, sources, force);
  return planned;
}

/** Plans every source to write its single-format payload to stdout. */
function stdoutPlan(
  sources: InputSource[],
  format: OutputFormat,
): PlannedOutput[] {
  return sources.map((_, i) => ({
    input: i,
    format,
    target: { kind: 'stdout' as const },
  }));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Lexically absolute path for equality checks: `resolve` normalizes `.`
 * and `..` without touching the filesystem (no symlink resolution).
 */
function absoluteLexical(path: string): string {
  return resolve(path);
}

/**
 * Whether two paths refer to the same file. Compares canonical paths
 * when both exist (covers `..`, symlinks, case differences); otherwise
 * compares lexical absolutes.
 */
async function sameFile(a: string, b: string): Promise<boolean> {
  const [ra, rb] = await Promise.all([realpathOrNull(a), realpathOrNull(b)]);
  if (ra !== null && rb !== null) return ra === rb;
  return absoluteLexical(a) === absoluteLexical(b);
}

async function realpathOrNull(path: string): Promise<string | null> {
  try {
    const { realpath } = await import('node:fs/promises');
    return await realpath(path);
  } catch {
    return null;
  }
}

/**
 * Sets `blocked` on outputs that collide, already exist, or would
 * overwrite their own input.
 */
async function applyBlockingPolicy(
  planned: PlannedOutput[],
  sources: InputSource[],
  force: boolean,
): Promise<void> {
  const claimed = new Map<string, string>();
  for (const p of planned) {
    if (p.target.kind !== 'file') continue;
    const path = p.target.path;
    const abs = absoluteLexical(path);
    const srcPath = sources[p.input]?.path;

    // Self-overwrite is refused even with --force: converting a file
    // must never destroy its own source.
    if (srcPath !== undefined && (await sameFile(srcPath, path))) {
      p.blocked = `refusing to overwrite input ${srcPath}`;
      continue;
    }
    const firstLabel = claimed.get(abs);
    if (firstLabel !== undefined) {
      p.blocked = `output collision with ${firstLabel}`;
      continue;
    }
    claimed.set(abs, path);
    if (!force && (await pathExists(path))) {
      p.blocked = 'output exists (use --force to overwrite)';
    }
  }
}

/** Errors produced while writing a planned output. */
export class WriteError extends Error {
  constructor(
    message: string,
    readonly kind: 'exists' | 'io' = 'io',
  ) {
    super(message);
    this.name = 'WriteError';
  }
}

let tmpCounter = 0;

function tempSibling(path: string): string {
  const name = path.split(/[\\/]/).pop() ?? 'output';
  tmpCounter += 1;
  return join(
    dirname(path),
    `.${name}.md2pdf-${process.pid}-${tmpCounter}.tmp`,
  );
}

/**
 * Atomically writes `bytes` to `path`: sibling temp file + rename.
 * With `force`, an existing target is replaced (remove + retry when the
 * platform rename refuses overwrite).
 *
 * @param path target file path.
 * @param bytes payload bytes.
 * @param force allow replacing an existing target.
 */
export async function writeAtomic(
  path: string,
  bytes: Uint8Array,
  force: boolean,
): Promise<void> {
  if (!force && (await pathExists(path))) {
    throw new WriteError('output exists (appeared during conversion; use --force)', 'exists');
  }
  const tmp = tempSibling(path);
  try {
    await writeFile(tmp, bytes);
  } catch (error) {
    await rm(tmp, { force: true }).catch(() => {});
    throw new WriteError(`write failed: ${errorMessage(error)}`);
  }
  try {
    await rename(tmp, path);
    return;
  } catch (first) {
    // Windows rename may refuse an existing target; with --force the
    // user accepted replacement, so remove and retry once.
    if (force && (await pathExists(path))) {
      await rm(path, { force: true }).catch(() => {});
      try {
        await rename(tmp, path);
        return;
      } catch {
        // fall through to cleanup + original error
      }
    }
    await rm(tmp, { force: true }).catch(() => {});
    throw new WriteError(`write failed: ${errorMessage(first)}`);
  }
}

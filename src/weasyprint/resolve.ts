/**
 * WeasyPrint binary discovery.
 *
 * WeasyPrint is an external dependency (Python + Pango; see docs/install.md)
 * and is never bundled. Resolution order:
 *
 * 1. `--weasyprint-bin <path>` flag;
 * 2. `MD2PDF_WEASYPRINT` environment variable;
 * 3. `weasyprint` on PATH (covers the official Windows executables);
 * 4. `python -m weasyprint`, then `python3 -m weasyprint`.
 *
 * Each candidate is probed with `--version`; the first that answers wins.
 * The result is cached for the process lifetime.
 */

import { execa } from 'execa';

/** A resolved WeasyPrint invocation. */
export interface WeasyPrintCommand {
  /** Executable to spawn. */
  command: string;
  /** Arguments prepended before the weasyprint CLI args (`-m weasyprint`). */
  prefixArgs: string[];
  /** Human-readable description for diagnostics. */
  display: string;
  /** Version string reported by `--version`, when probeable. */
  version?: string;
}

/** Outcome of binary discovery. */
export type ResolveResult =
  | { ok: true; command: WeasyPrintCommand }
  | { ok: false; attempts: string[] };

/** One candidate invocation to probe. */
interface Candidate {
  command: string;
  prefixArgs: string[];
  display: string;
}

const PROBE_TIMEOUT_MS = 15_000;

let cached: Promise<ResolveResult> | null = null;

/**
 * Resolves the WeasyPrint binary, honoring `--weasyprint-bin` and
 * `MD2PDF_WEASYPRINT` before PATH and `python -m` fallbacks.
 *
 * @param override explicit `--weasyprint-bin` value.
 * @param env environment map (injectable for tests).
 * @returns the resolved command or the list of failed probes.
 */
export function resolveWeasyPrint(
  override?: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<ResolveResult> {
  if (cached === null) {
    cached = resolveWeasyPrintUncached(override, env);
  }
  return cached;
}

/** Test hook: clears the cached resolution. */
export function resetWeasyPrintCache(): void {
  cached = null;
}

async function resolveWeasyPrintUncached(
  override: string | undefined,
  env: NodeJS.ProcessEnv,
): Promise<ResolveResult> {
  const candidates: Candidate[] = [];
  if (override) {
    candidates.push({
      command: override,
      prefixArgs: [],
      display: override,
    });
  }
  const envBin = env.MD2PDF_WEASYPRINT;
  if (envBin) {
    candidates.push({
      command: envBin,
      prefixArgs: [],
      display: envBin,
    });
  }
  candidates.push(
    { command: 'weasyprint', prefixArgs: [], display: 'weasyprint' },
    {
      command: 'python',
      prefixArgs: ['-m', 'weasyprint'],
      display: 'python -m weasyprint',
    },
    {
      command: 'python3',
      prefixArgs: ['-m', 'weasyprint'],
      display: 'python3 -m weasyprint',
    },
  );

  const attempts: string[] = [];
  for (const candidate of candidates) {
    const version = await probe(candidate);
    if (version !== null) {
      return {
        ok: true,
        command: { ...candidate, version },
      };
    }
    attempts.push(candidate.display);
  }
  return { ok: false, attempts };
}

/**
 * Runs `<candidate> --version`; returns the reported version string, or
 * null when the candidate cannot execute or does not answer in time.
 */
async function probe(candidate: Candidate): Promise<string | null> {
  try {
    const result = await execa(
      candidate.command,
      [...candidate.prefixArgs, '--version'],
      {
        reject: false,
        timeout: PROBE_TIMEOUT_MS,
        stdout: 'pipe',
        stderr: 'pipe',
      },
    );
    if (result.failed || result.exitCode !== 0) return null;
    const text = `${result.stdout ?? ''}`.trim();
    return text.length > 0 ? text.split('\n')[0] : 'unknown';
  } catch {
    return null;
  }
}

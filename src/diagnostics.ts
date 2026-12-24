/**
 * Diagnostic formatting and machine-readable reporting.
 *
 * Mirrors the reference CLI's stderr contract: every diagnostic prints as
 * `md2pdf: <source>[:line[:col]]: <severity>: <message> [<code>]`, info
 * diagnostics only appear at `-v`, and `--report-json` appends a JSON
 * document on stderr for scripting.
 */

import type { Diagnostic } from '@overklassniy/md2pdf-core';
import type { InputFailure } from './inputs';

/** Per-source conversion outcome used by reporting. */
export interface SourceReport {
  /** Display name of the input. */
  name: string;
  /** Non-info diagnostics found while rendering (empty when clean). */
  diagnostics: Diagnostic[];
  /** Per-target write outcomes. */
  writes: WriteOutcome[];
  /** Wall-clock conversion time in milliseconds. */
  elapsedMs: number;
}

/** One attempted output write (or refusal). */
export interface WriteOutcome {
  /** Display string for the target (path or `stdout`). */
  target: string;
  ok: boolean;
  /** Failure reason when `ok` is false. */
  error?: string;
}

/**
 * Prints one diagnostic in the contract format. Info diagnostics are
 * suppressed unless `verbose` is at least 1.
 *
 * @param name source display name.
 * @param d diagnostic.
 * @param verbose verbosity level.
 */
export function printDiagnostic(
  name: string,
  d: Diagnostic,
  verbose: number,
): void {
  if (d.severity === 'info' && verbose === 0) return;
  const pos =
    d.line !== undefined
      ? d.column !== undefined
        ? `:${d.line}:${d.column}`
        : `:${d.line}`
      : '';
  const code = d.code ? ` [${d.code}]` : '';
  process.stderr.write(
    `md2pdf: ${name}${pos}: ${d.severity}: ${d.message}${code}\n`,
  );
}

/** Prints one input-resolution failure. */
export function printFailure(failure: InputFailure): void {
  process.stderr.write(`md2pdf: ${failure.label}: error: ${failure.reason}\n`);
}

/** JSON report emitted by `--report-json`. */
export interface JsonReport {
  /** Number of inputs that produced at least one written output. */
  converted: number;
  /** Number of failed entries (input failures + sources with no writes). */
  failed: number;
  /** Whether any non-info diagnostic or write error occurred. */
  degraded: boolean;
  /** The exit code the run produced. */
  exitCode: number;
  failures: InputFailure[];
  sources: Array<{
    name: string;
    elapsedMs: number;
    diagnostics: Diagnostic[];
    writes: WriteOutcome[];
  }>;
}

/**
 * Builds the JSON report for `--report-json`.
 *
 * @param failures input-resolution failures.
 * @param reports per-source outcomes.
 * @param converted count of sources with >= 1 successful write.
 * @param failedEntries count of failed entries.
 * @param degraded whether degradations were seen.
 * @param exitCode final exit code.
 * @returns report object (serialize with JSON.stringify).
 */
export function buildJsonReport(
  failures: InputFailure[],
  reports: SourceReport[],
  converted: number,
  failedEntries: number,
  degraded: boolean,
  exitCode: number,
): JsonReport {
  return {
    converted,
    failed: failedEntries,
    degraded,
    exitCode,
    failures,
    sources: reports.map((r) => ({
      name: r.name,
      elapsedMs: r.elapsedMs,
      diagnostics: r.diagnostics,
      writes: r.writes,
    })),
  };
}

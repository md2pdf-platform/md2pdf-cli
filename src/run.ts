/**
 * Top-level run orchestration, mirroring the reference CLI's `main.rs`:
 * resolve inputs, plan outputs, execute with bounded parallelism, report,
 * and compute the stable exit code.
 *
 * Exit codes: 0 clean, 1 degraded output written, 2 partial batch
 * failure, 3 total failure, 4 usage error.
 */

import { availableParallelism } from 'node:os';
import type { Diagnostic } from '@overklassniy/md2pdf-core';
import {
  buildJsonReport,
  printDiagnostic,
  printFailure,
  type SourceReport,
} from './diagnostics';
import { workerCount, type CliConfig } from './config';
import { processSource, type SourceOutcome } from './convert';
import { resolveInputs, type ResolvedInputs } from './inputs';
import { planOutputs, type PlannedOutput } from './outputs';
import { resolveWeasyPrint, type ResolveResult } from './weasyprint/resolve';

/** Exit codes of the CLI contract. */
export const EXIT_OK = 0;
export const EXIT_DEGRADED = 1;
export const EXIT_PARTIAL = 2;
export const EXIT_TOTAL = 3;
export const EXIT_USAGE = 4;

/**
 * Runs the full CLI pipeline for one invocation.
 *
 * @param config validated configuration.
 * @param inputs positional INPUT arguments.
 * @returns process exit code.
 */
export async function run(
  config: CliConfig,
  inputs: string[],
): Promise<number> {
  const resolved = await resolveInputs(inputs, config.maxInputSize);

  // Documented contract: a glob matching nothing is a usage error
  // (exit 4) — but only when it is the sole problem. Mixed with real
  // input failures or alongside resolved sources it stays a batch
  // failure/partial result.
  if (
    resolved.sources.length === 0 &&
    resolved.failures.length > 0 &&
    resolved.failures.every((f) => f.usage === true)
  ) {
    for (const failure of resolved.failures) {
      printFailure(failure);
    }
    return EXIT_USAGE;
  }

  const planned = await planOutputs(
    resolved.sources,
    config.formats,
    config.output,
    config.force,
  );
  if (!Array.isArray(planned)) {
    process.stderr.write(`md2pdf: ${planned.message}\n`);
    return planned.kind === 'usage' ? EXIT_USAGE : EXIT_TOTAL;
  }

  // Resolve WeasyPrint once up front when PDF output was requested; the
  // probe result is shared by every source (and surfaced per-output when
  // it failed).
  const weasy: ResolveResult = config.formats.includes('pdf')
    ? await resolveWeasyPrint(config.weasyprintBin)
    : { ok: false, attempts: [] };

  const outcomes = await execute(
    resolved,
    planned,
    config,
    weasy,
  );

  return report(resolved, outcomes, config);
}

/** Groups planned outputs by input index. */
function groupPlanned(planned: PlannedOutput[]): PlannedOutput[][] {
  const groups: PlannedOutput[][] = [];
  for (const p of planned) {
    while (groups.length <= p.input) groups.push([]);
    groups[p.input].push(p);
  }
  return groups;
}

/**
 * Runs every source through the pipeline with bounded parallelism.
 * Sources whose outputs are all blocked are failed without rendering.
 */
async function execute(
  resolved: ResolvedInputs,
  planned: PlannedOutput[],
  config: CliConfig,
  weasy: ResolveResult,
): Promise<SourceOutcome[]> {
  const groups = groupPlanned(planned);
  const n = resolved.sources.length;
  const workers = workerCount(
    config.jobs,
    n,
    availableParallelism(),
  );

  const outcomes: (SourceOutcome | undefined)[] = new Array(n);
  let next = 0;

  async function worker(): Promise<void> {
    for (;;) {
      const i = next;
      next += 1;
      if (i >= n) return;
      const source = resolved.sources[i];
      const plannedFor = groups[i] ?? [];
      try {
        outcomes[i] = await processSource(
          source,
          plannedFor,
          config,
          weasy,
          config.quiet,
        );
      } catch (error) {
        // A render crash must not take down the batch: every planned
        // output of this source fails, peers continue.
        outcomes[i] = {
          name: source.name,
          writes: plannedFor.map((p) => ({
            target:
              p.target.kind === 'stdout' ? 'stdout' : p.target.path,
            ok: false,
            error: `internal error: ${error instanceof Error ? error.message : String(error)}`,
          })),
          elapsedMs: 0,
        };
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(workers, Math.max(1, n)) }, () => worker()),
  );
  return outcomes.map((o, i) => {
    if (o !== undefined) return o;
    // Sources beyond `planned` coverage (no outputs planned) still need
    // an outcome row so they count as failed entries.
    const source = resolved.sources[i];
    return {
      name: source.name,
      writes: [],
      elapsedMs: 0,
    };
  });
}

/** Prints diagnostics and the summary, then computes the exit code. */
function report(
  resolved: ResolvedInputs,
  outcomes: SourceOutcome[],
  config: CliConfig,
): number {
  let failedEntries = resolved.failures.length;
  let okEntries = 0;
  let degraded = false;
  const reports: SourceReport[] = [];

  for (const failure of resolved.failures) {
    printFailure(failure);
  }

  for (const outcome of outcomes) {
    const timing = config.verbose > 0 ? ` (${outcome.elapsedMs}ms)` : '';
    const allDiagnostics: Diagnostic[] = [];
    if (outcome.computation !== undefined) {
      allDiagnostics.push(...outcome.computation.diagnostics);
      for (const fr of outcome.computation.formats) {
        allDiagnostics.push(...fr.diagnostics);
      }
    }
    for (const d of allDiagnostics) {
      printDiagnostic(outcome.name, d, config.verbose);
      if (d.severity !== 'info') degraded = true;
    }

    const report: SourceReport = {
      name: outcome.name,
      diagnostics: allDiagnostics,
      writes: outcome.writes,
      elapsedMs: outcome.elapsedMs,
    };
    reports.push(report);

    let wrote = 0;
    for (const w of outcome.writes) {
      if (w.ok) {
        wrote += 1;
        if (!config.quiet) {
          process.stderr.write(`md2pdf: wrote ${w.target}${timing}\n`);
        }
      } else {
        process.stderr.write(
          `md2pdf: ${outcome.name}: error: ${w.error ?? 'unknown error'}\n`,
        );
        degraded = true;
      }
    }
    if (wrote > 0) {
      okEntries += 1;
    } else {
      failedEntries += 1;
    }
  }

  if (!config.quiet) {
    process.stderr.write(
      `md2pdf: ${okEntries} input${okEntries === 1 ? '' : 's'} converted, ` +
        `${failedEntries} failed\n`,
    );
  }

  const exitCode =
    okEntries === 0
      ? EXIT_TOTAL
      : failedEntries > 0
        ? EXIT_PARTIAL
        : degraded
          ? EXIT_DEGRADED
          : EXIT_OK;

  if (config.reportJson) {
    const json = buildJsonReport(
      resolved.failures,
      reports,
      okEntries,
      failedEntries,
      degraded,
      exitCode,
    );
    process.stderr.write(`${JSON.stringify(json, null, 2)}\n`);
  }

  return exitCode;
}

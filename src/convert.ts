/**
 * Per-input conversion: markdown text to output bytes.
 *
 * Mirrors the reference CLI's `convert.rs` + `process_source`: one input
 * is rendered once into a shared {@link DocumentComputation}, then each
 * needed format produces bytes independently — a failure in one format
 * never affects the others (`--to both` degrades per-format).
 */

import { writeSync } from 'node:fs';
import type { Diagnostic } from '@overklassniy/md2pdf-core';
import type { CliConfig, OutputFormat } from './config';
import type { InputSource } from './inputs';
import type { PlannedOutput, Target } from './outputs';
import { writeAtomic, WriteError } from './outputs';
import { computeDocument, type DocumentComputation } from './render/document';
import { renderHtml } from './render/html';
import { renderPdf } from './render/pdf';
import type { ResolveResult } from './weasyprint/resolve';
import type { WriteOutcome } from './diagnostics';

/** Result of rendering one format for one input. */
export interface FormatResult {
  format: OutputFormat;
  /** Rendered bytes, or a fatal error message. */
  outcome: { ok: true; bytes: Uint8Array } | { ok: false; error: string };
  /** Format-stage diagnostics. */
  diagnostics: Diagnostic[];
}

/** Everything produced by converting one input. */
export interface InputComputation {
  /** Shared render diagnostics (parse/render/math-fallback). */
  diagnostics: Diagnostic[];
  /** Per-format results aligned with the needed formats. */
  formats: FormatResult[];
}

/** Per-source computation plus write outcomes. */
export interface SourceOutcome {
  name: string;
  computation?: InputComputation;
  writes: WriteOutcome[];
  elapsedMs: number;
}

/**
 * Writes payload bytes to stdout (fd 1). A closed pipe (e.g. `| head`)
 * counts as success: the consumer got what it asked for.
 *
 * @param bytes payload.
 */
export function writeStdout(bytes: Uint8Array): void {
  let offset = 0;
  while (offset < bytes.length) {
    try {
      offset += writeSync(1, bytes, offset, bytes.length - offset);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EPIPE') return;
      throw error;
    }
  }
}

function targetLabel(target: Target): string {
  return target.kind === 'stdout' ? 'stdout' : target.path;
}

/**
 * Converts one source and writes its unblocked outputs.
 *
 * @param source resolved input.
 * @param plannedFor planned outputs belonging to this input.
 * @param config validated CLI configuration.
 * @param weasy resolved WeasyPrint probe (only consulted for pdf).
 * @param quiet suppress the "converting" progress line.
 * @returns the source outcome for reporting.
 */
export async function processSource(
  source: InputSource,
  plannedFor: PlannedOutput[],
  config: CliConfig,
  weasy: ResolveResult,
  quiet: boolean,
): Promise<SourceOutcome> {
  const start = Date.now();
  if (!quiet) {
    process.stderr.write(`md2pdf: converting ${source.name}\n`);
  }

  // Only render formats that have at least one unblocked output.
  const needed = [
    ...new Set(
      plannedFor.filter((p) => p.blocked === undefined).map((p) => p.format),
    ),
  ];

  let computation: InputComputation | undefined;
  let doc: DocumentComputation | undefined;
  if (needed.length > 0) {
    doc = await computeDocument(source, {
      mermaidFallback: config.mermaidFallback,
      mathFallback: config.mathFallback,
    });
    const formats: FormatResult[] = [];
    for (const format of needed) {
      if (format === 'html') {
        const result = await renderHtml(doc, config);
        formats.push({
          format,
          outcome: { ok: true, bytes: result.bytes },
          diagnostics: result.diagnostics,
        });
      } else {
        const result = await renderPdf(doc, source, config, weasy);
        formats.push(
          result.ok
            ? {
                format,
                outcome: { ok: true, bytes: result.bytes },
                diagnostics: result.diagnostics,
              }
            : {
                format,
                outcome: { ok: false, error: result.error },
                diagnostics: result.diagnostics,
              },
        );
      }
    }
    computation = { diagnostics: doc.diagnostics, formats };
  }

  const writes: WriteOutcome[] = [];
  for (const p of plannedFor) {
    const target = targetLabel(p.target);
    if (p.blocked !== undefined) {
      writes.push({ target, ok: false, error: p.blocked });
      continue;
    }
    const fr = computation?.formats.find((f) => f.format === p.format);
    if (fr === undefined) {
      writes.push({
        target,
        ok: false,
        error: 'internal error: missing format result',
      });
      continue;
    }
    if (!fr.outcome.ok) {
      writes.push({ target, ok: false, error: fr.outcome.error });
      continue;
    }
    try {
      if (p.target.kind === 'stdout') {
        writeStdout(fr.outcome.bytes);
      } else {
        await writeAtomic(p.target.path, fr.outcome.bytes, config.force);
      }
      writes.push({ target, ok: true });
    } catch (error) {
      const message =
        error instanceof WriteError
          ? error.message
          : error instanceof Error
            ? error.message
            : String(error);
      writes.push({ target, ok: false, error: message });
    }
  }

  return {
    name: source.name,
    computation,
    writes,
    elapsedMs: Date.now() - start,
  };
}

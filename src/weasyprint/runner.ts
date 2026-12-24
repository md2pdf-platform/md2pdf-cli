/**
 * WeasyPrint process orchestration.
 *
 * Spawns `weasyprint -u <base-url> <input.html> <output.pdf>` via execa.
 * `--presentational-hints` stays at its default (off): the md2pdf dialect
 * styles everything through CSS classes, and presentational hints would
 * leak HTML attributes into print styling the web version never sees.
 */

import { readFile } from 'node:fs/promises';
import { execa } from 'execa';
import type { WeasyPrintCommand } from './resolve';

/** Options for {@link runWeasyPrint}. */
export interface RunOptions {
  /** Standalone HTML file to convert. */
  inputPath: string;
  /** PDF output path (must not exist yet or be replaceable). */
  outputPath: string;
  /**
   * Base URL for relative references (images, fonts). Passed as
   * `weasyprint -u`; typically a `file://` URL of the input's directory.
   */
  baseUrl: string;
  /** Process timeout in milliseconds; 0 disables it. */
  timeoutMs: number;
}

/** Result of a WeasyPrint invocation. */
export type RunResult =
  | { ok: true }
  | { ok: false; message: string; timedOut: boolean };

/**
 * Runs WeasyPrint on `inputPath`, writing `outputPath`.
 *
 * @param command resolved binary invocation.
 * @param options run parameters.
 * @returns success, or a failure description with timeout flag.
 */
export async function runWeasyPrint(
  command: WeasyPrintCommand,
  options: RunOptions,
): Promise<RunResult> {
  const args = [
    ...command.prefixArgs,
    '-u',
    options.baseUrl,
    options.inputPath,
    options.outputPath,
  ];

  const result = await execa(command.command, args, {
    reject: false,
    timeout: options.timeoutMs > 0 ? options.timeoutMs : undefined,
    stdout: 'pipe',
    stderr: 'pipe',
    // WeasyPrint logs progress to stderr; keep it for diagnostics but do
    // not let a chatty backend fail the run through maxBuffer.
    maxBuffer: 16 * 1024 * 1024,
  });

  if (result.failed || result.exitCode !== 0 || result.timedOut) {
    const detail = stderrTail(result.stderr);
    const timedOut = result.timedOut;
    const reason = timedOut
      ? `timed out after ${Math.round(options.timeoutMs / 1000)}s`
      : `exited with code ${result.exitCode ?? 'unknown'}`;
    return {
      ok: false,
      timedOut,
      message: `weasyprint ${reason}${detail ? `: ${detail}` : ''}`,
    };
  }
  return { ok: true };
}

/** Last non-empty stderr lines, trimmed for diagnostics. */
function stderrTail(stderr: unknown): string {
  const text = typeof stderr === 'string' ? stderr : String(stderr ?? '');
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  return lines.slice(-3).join(' | ').slice(0, 500);
}

/**
 * Validates that `path` holds a plausible PDF: non-empty and starting
 * with the `%PDF-` magic.
 *
 * @param path file to check.
 * @returns true when the file looks like a PDF.
 */
export async function isPdfFile(path: string): Promise<boolean> {
  try {
    const handle = await readFile(path);
    return (
      handle.length > 5 &&
      handle[0] === 0x25 && // %
      handle[1] === 0x50 && // P
      handle[2] === 0x44 && // D
      handle[3] === 0x46 && // F
      handle[4] === 0x2d // -
    );
  } catch {
    return false;
  }
}


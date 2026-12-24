/**
 * Parsed and validated CLI configuration.
 *
 * Mirrors the option surface of the reference Rust CLI plus the Node
 * additions (`--weasyprint-bin`, `--timeout`, `--report-json`, `doctor`).
 * Validation lives here so {@link ../cli} stays a thin commander wrapper.
 */

/** Output format selector (`-t/--to`). */
export type OutputFormat = 'pdf' | 'html';

/** Paper size flag values, already mapped to core's PageSettings names. */
export type PaperFormat = 'A4' | 'Letter' | 'Legal';

export type Orientation = 'portrait' | 'landscape';
export type MarginPreset = 'none' | 'narrow' | 'normal' | 'wide';

/** Failure fallback modes for mermaid and math rendering. */
export type FallbackMode = 'error' | 'source';

/** Fully validated runtime configuration. */
export interface CliConfig {
  /** Raw `-o/--output` value; undefined means derive outputs. */
  output?: string;
  /** Formats to produce, in `--to` order. */
  formats: OutputFormat[];
  /** Paper size (PDF only). */
  format: PaperFormat;
  /** Page orientation (PDF only). */
  orientation: Orientation;
  /** Margin preset (PDF only). */
  margin: MarginPreset;
  /** Running header text (PDF only). */
  header?: string;
  /** Emit "N / Total" page numbers (PDF only). */
  pageNumbers: boolean;
  /** Mermaid failure mode. */
  mermaidFallback: FallbackMode;
  /** Math failure mode. */
  mathFallback: FallbackMode;
  /** Reserved remote-image fetch opt-in; currently a no-op. */
  fetchImages: boolean;
  /** `--lang` override; document front matter wins otherwise. */
  lang?: string;
  /** Input byte cap. */
  maxInputSize: number;
  /** Batch parallelism; undefined = min(cpus, 8). */
  jobs?: number;
  /** Allow overwriting existing outputs. */
  force: boolean;
  /** Suppress progress and summary output. */
  quiet: boolean;
  /** Verbosity level; 0 = default, >=1 shows info diagnostics and timing. */
  verbose: number;
  /** Explicit WeasyPrint binary path (`--weasyprint-bin`). */
  weasyprintBin?: string;
  /** WeasyPrint process timeout in milliseconds. */
  timeoutMs: number;
  /** Emit a JSON report on stderr after the run. */
  reportJson: boolean;
}

/** Options accepted by {@link parseSize}. */
const SIZE_SUFFIXES: Record<string, number> = {
  '': 1,
  b: 1,
  k: 1 << 10,
  kb: 1 << 10,
  kib: 1 << 10,
  m: 1 << 20,
  mb: 1 << 20,
  mib: 1 << 20,
  g: 1 << 30,
  gb: 1 << 30,
  gib: 1 << 30,
};

/**
 * Parses a byte size: plain integer, or integer + K/M/G suffix
 * (powers of 1024, case-insensitive, optional trailing B/iB).
 *
 * @param value raw option text.
 * @returns size in bytes.
 * @throws Error when the value is not a valid size.
 */
export function parseSize(value: string): number {
  const trimmed = value.trim();
  const split = trimmed.search(/[a-zA-Z]/);
  const numPart = split === -1 ? trimmed : trimmed.slice(0, split);
  const suffix = (split === -1 ? '' : trimmed.slice(split)).trim().toLowerCase();
  if (!/^\d+$/.test(numPart.trim())) {
    throw new Error(`invalid size ${JSON.stringify(value)}: expected an integer`);
  }
  const mult = SIZE_SUFFIXES[suffix];
  if (mult === undefined) {
    throw new Error(`invalid size suffix ${JSON.stringify(suffix)} in ${JSON.stringify(value)}`);
  }
  const result = Number(numPart.trim()) * mult;
  if (!Number.isSafeInteger(result)) {
    throw new Error(`size ${JSON.stringify(value)} overflows`);
  }
  return result;
}

/**
 * Derives the ordered format list from `-t/--to`.
 *
 * @param to raw `--to` value.
 * @returns formats in emission order (`both` = pdf then html).
 */
export function formatsFor(to: 'pdf' | 'html' | 'both'): OutputFormat[] {
  if (to === 'both') return ['pdf', 'html'];
  return [to];
}

/** Default WeasyPrint timeout: generous for remote-image fetches. */
export const DEFAULT_TIMEOUT_MS = 120_000;

/** Default input size cap: 64 MiB, matching the reference CLI. */
export const DEFAULT_MAX_INPUT_SIZE = 64 * 1024 * 1024;

/**
 * Effective worker count for batch conversion.
 *
 * @param jobs explicit `-j` value, or undefined for the default.
 * @param inputCount resolved input count (workers never exceed it).
 * @param cpuCount logical CPU count.
 * @returns worker count, at least 1.
 */
export function workerCount(
  jobs: number | undefined,
  inputCount: number,
  cpuCount: number,
): number {
  const requested = jobs ?? Math.min(cpuCount, 8);
  return Math.max(1, Math.min(requested, Math.max(1, inputCount)));
}

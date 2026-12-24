/**
 * Shared per-input render pipeline.
 *
 * Runs core's `renderMarkdown` once per source and post-processes the
 * result into the CLI's diagnostic contract:
 *
 * - `--mermaid-fallback error|source` maps to diagnostic severity
 *   (error vs warning), mirroring the reference CLI's `Fallback` mode;
 *   the emitted markup is core's `.mermaid--error` block either way;
 * - math failures never throw and never surface as core diagnostics —
 *   they appear as `.katex-error` spans, so they are detected in the HTML
 *   and synthesized into `math-render-failed` diagnostics here.
 */

import {
  renderMarkdown,
  type Diagnostic,
} from '@overklassniy/md2pdf-core';
import type { FallbackMode } from '../config';
import type { InputSource } from '../inputs';

/** Everything produced by rendering one input's markdown once. */
export interface DocumentComputation {
  /** Serialized inner HTML of the `.markdown-body` element. */
  bodyHtml: string;
  /** Parse/render diagnostics plus synthesized math-failure entries. */
  diagnostics: Diagnostic[];
  /** Document title resolved from front matter or the first H1. */
  title: string;
  /** `lang` front matter value when present and a string. */
  lang?: string;
}

/** Options controlling the shared render pass. */
export interface ComputeOptions {
  mermaidFallback: FallbackMode;
  mathFallback: FallbackMode;
}

const KATEX_ERROR_PATTERN = /katex-error/g;

/**
 * Renders one source's markdown to body HTML plus diagnostics.
 *
 * @param source resolved input.
 * @param options fallback modes.
 * @returns the computation shared by all requested formats.
 */
export async function computeDocument(
  source: InputSource,
  options: ComputeOptions,
): Promise<DocumentComputation> {
  const result = await renderMarkdown(source.markdown, {});

  const diagnostics: Diagnostic[] = result.diagnostics.map((d) =>
    d.code === 'mermaid-render' && options.mermaidFallback === 'error'
      ? { ...d, severity: 'error' as const }
      : d,
  );

  // rehype-katex reports failures only as .katex-error spans (its vfile
  // messages are not surfaced by core), so count them here.
  const katexErrors = result.html.match(KATEX_ERROR_PATTERN)?.length ?? 0;
  for (let i = 0; i < katexErrors; i += 1) {
    diagnostics.push({
      severity: options.mathFallback === 'error' ? 'error' : 'warning',
      code: 'math-render-failed',
      message: 'math render failed, source shown',
    });
  }

  return {
    bodyHtml: result.html,
    diagnostics,
    title: result.title,
    lang: result.lang,
  };
}

/**
 * Resolves the document language: front matter `lang` wins, then
 * `--lang`, then `en` — the reference CLI's documented precedence.
 *
 * @param doc computed document.
 * @param cliLang `--lang` value.
 * @returns BCP-47-ish language tag for the `<html lang>` attribute.
 */
export function resolveLang(
  doc: DocumentComputation,
  cliLang: string | undefined,
): string {
  return doc.lang ?? cliLang ?? 'en';
}

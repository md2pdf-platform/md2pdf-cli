/**
 * `-t html` flow: computed document to standalone HTML bytes.
 *
 * Replicates the web app's `exportHtml()`: the same
 * `buildStandaloneHtmlDocument` wrapper, the document stylesheet, and the
 * rule that KaTeX woff2 fonts are embedded as data URIs only when the
 * document actually contains math — with the CDN stylesheet kept as a
 * last-resort fallback when every font embed fails.
 */

import { buildStandaloneHtmlDocument, type Diagnostic } from '@overklassniy/md2pdf-core';
import type { CliConfig } from '../config';
import {
  embedDocumentFonts,
  getCliBaseCss,
  getDocumentCss,
} from '../assets';
import { resolveLang, type DocumentComputation } from './document';

/** KaTeX CDN fallback, identical to the web export's last resort. */
const KATEX_CDN_LINK =
  '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16/dist/katex.min.css" />';

/** Result of rendering one input to HTML. */
export interface HtmlResult {
  bytes: Uint8Array;
  /** Format-stage diagnostics (currently only font-embed notes). */
  diagnostics: Diagnostic[];
}

/**
 * Builds the standalone HTML document for one computed input.
 *
 * @param doc shared computation from {@link computeDocument}.
 * @param config validated CLI configuration.
 * @returns HTML bytes plus format-stage diagnostics.
 */
export async function renderHtml(
  doc: DocumentComputation,
  config: CliConfig,
): Promise<HtmlResult> {
  const diagnostics: Diagnostic[] = [];
  let cssText = `${await getDocumentCss()}\n${await getCliBaseCss()}`;
  let extraHead = '';

  if (doc.bodyHtml.includes('katex')) {
    const result = await embedDocumentFonts(cssText, ['woff2'], diagnostics);
    cssText = result.css;
    if (result.embedded === 0) {
      extraHead = KATEX_CDN_LINK;
    }
  }

  const html = buildStandaloneHtmlDocument({
    title: doc.title,
    bodyHtml: doc.bodyHtml,
    cssText,
    lang: resolveLang(doc, config.lang),
    extraHead,
  });

  return { bytes: Buffer.from(html, 'utf8'), diagnostics };
}

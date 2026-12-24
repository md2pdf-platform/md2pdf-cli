/**
 * `-t pdf` flow: computed document to PDF bytes via WeasyPrint.
 *
 * The standalone HTML is assembled with the PDF stylesheet stack —
 * document CSS, CLI base rules, WeasyPrint overrides, the bundled font
 * pack, the `@page` rule from `buildWeasyPageCss`, and KaTeX fonts
 * embedded as data URIs when the document contains math — written to a
 * temp file, converted by the external `weasyprint` binary with
 * `-u <input dir>` so relative image paths resolve against the source
 * document's directory, then validated (`%PDF-` magic) and read back.
 */

import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  buildStandaloneHtmlDocument,
  buildWeasyPageCss,
  type Diagnostic,
  type PageSettings,
} from '@overklassniy/md2pdf-core';
import type { CliConfig } from '../config';
import {
  embedDocumentFonts,
  getCliBaseCss,
  getDocumentCss,
  getPrintFontsCss,
  getPrintWeasyCss,
} from '../assets';
import type { InputSource } from '../inputs';
import { resolveLang, type DocumentComputation } from './document';
import { prepareHtmlForWeasyPrint } from './pdf-html';
import type { ResolveResult } from '../weasyprint/resolve';
import { isPdfFile, runWeasyPrint } from '../weasyprint/runner';

/** Result of rendering one input to PDF. */
export type PdfResult =
  | { ok: true; bytes: Uint8Array; diagnostics: Diagnostic[] }
  | { ok: false; error: string; diagnostics: Diagnostic[] };

/**
 * Page settings derived from CLI flags. `paged` stays false: it only
 * matters to the web app's paged.js path.
 */
function pageSettings(config: CliConfig): PageSettings {
  return {
    format: config.format,
    orientation: config.orientation,
    margin: config.margin,
    paged: false,
    headerText: config.header ?? '',
    pageNumbers: config.pageNumbers,
  };
}

/**
 * Renders one computed document to PDF bytes.
 *
 * @param doc shared computation from {@link computeDocument}.
 * @param source resolved input (for the image base URL).
 * @param config validated CLI configuration.
 * @param weasy resolved WeasyPrint binary, or the failed probe record.
 * @returns PDF bytes, or an error message for the write record.
 */
export async function renderPdf(
  doc: DocumentComputation,
  source: InputSource,
  config: CliConfig,
  weasy: ResolveResult,
): Promise<PdfResult> {
  // Format-stage diagnostics only; the shared computation diagnostics are
  // reported separately by the caller (mirrors the reference CLI's
  // InputComputation/FormatResult split).
  const diagnostics: Diagnostic[] = [];

  const settings = pageSettings(config);
  if (
    settings.margin === 'none' &&
    (settings.headerText.trim().length > 0 || settings.pageNumbers)
  ) {
    diagnostics.push({
      severity: 'warning',
      code: 'page-chrome',
      message:
        "margin preset 'none' leaves no margin area; " +
        'header and page numbers are not rendered',
    });
  }

  if (!weasy.ok) {
    return {
      ok: false,
      diagnostics,
      error:
        'weasyprint not found (install it or pass --weasyprint-bin; ' +
        `see docs/install.md). Probed: ${weasy.attempts.join(', ')}`,
    };
  }

  let cssText = [
    await getDocumentCss(),
    await getCliBaseCss(),
    await getPrintWeasyCss(),
    await getPrintFontsCss(),
    buildWeasyPageCss(settings),
  ].join('\n');

  if (doc.bodyHtml.includes('katex')) {
    // WeasyPrint reads woff2 through fontTools; ttf is embedded too so a
    // backend without woff2 support still gets correct math fonts.
    const result = await embedDocumentFonts(
      cssText,
      ['woff2', 'ttf'],
      diagnostics,
    );
    cssText = result.css;
  }

  const html = buildStandaloneHtmlDocument({
    title: doc.title,
    // WeasyPrint cannot resolve SVG var()/currentColor, form checkboxes
    // or img dimension attributes the way browsers do; the body markup
    // is rewritten for the paged renderer only.
    bodyHtml: prepareHtmlForWeasyPrint(doc.bodyHtml),
    cssText,
    lang: resolveLang(doc, config.lang),
  });

  const workDir = await mkdtemp(join(tmpdir(), 'md2pdf-'));
  try {
    const inputPath = join(workDir, 'document.html');
    const outputPath = join(workDir, 'document.pdf');
    await writeFile(inputPath, html, 'utf8');

    // Relative references resolve against the input document's directory,
    // matching the web app's asset_root behavior. The trailing separator
    // keeps `file:///dir/img.png` joins correct.
    const baseDir = source.baseDir;
    const baseUrl = pathToFileURL(`${baseDir}/`).href;

    const run = await runWeasyPrint(weasy.command, {
      inputPath,
      outputPath,
      baseUrl,
      timeoutMs: config.timeoutMs,
    });
    if (!run.ok) {
      return { ok: false, diagnostics, error: run.message };
    }
    if (!(await isPdfFile(outputPath))) {
      return {
        ok: false,
        diagnostics,
        error: 'weasyprint finished but the output is not a PDF',
      };
    }
    const bytes = await readFile(outputPath);
    return { ok: true, bytes, diagnostics };
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * Runtime access to bundled assets.
 *
 * The published package is a zero-dependency bundle, so vendor CSS and
 * font binaries are materialized by `scripts/gen-assets.ts` into
 * `assets/generated/` (gitignored, packed via `prepack`) and read relative
 * to this module's URL — which resolves to the package root both from
 * `src/` (tsx dev) and from the bundled `dist/` chunks.
 */

import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectFontUrls,
  type Diagnostic,
  type FontExtension,
} from '@overklassniy/md2pdf-core';

const here = dirname(fileURLToPath(import.meta.url));
const assetsRoot = join(here, '..', 'assets');

/**
 * Absolute path inside the package's `assets/` directory.
 *
 * @param segments path segments below `assets/`.
 * @returns absolute filesystem path.
 */
export function assetPath(...segments: string[]): string {
  return join(assetsRoot, ...segments);
}

const cache = new Map<string, Promise<string>>();

/**
 * Reads a text asset, caching the promise so repeated renders reuse it.
 *
 * @param relPath path relative to `assets/`.
 * @returns file contents as UTF-8 text.
 */
export function readAssetText(relPath: string): Promise<string> {
  let hit = cache.get(relPath);
  if (hit === undefined) {
    hit = readFile(join(assetsRoot, relPath), 'utf8');
    cache.set(relPath, hit);
  }
  return hit;
}

/** Concatenated vendor + authored document CSS (font URLs intact). */
export function getDocumentCss(): Promise<string> {
  return readAssetText(join('generated', 'document.css'));
}

/** Shared base rules (body margin reset) for HTML and PDF output. */
export function getCliBaseCss(): Promise<string> {
  return readAssetText(join('css', 'cli-base.css'));
}

/** WeasyPrint-only overrides: fonts and print layout neutralization. */
export function getPrintWeasyCss(): Promise<string> {
  return readAssetText(join('css', 'print-weasy.css'));
}

/** @font-face rules with woff2 data URIs for the bundled font pack. */
export function getPrintFontsCss(): Promise<string> {
  return readAssetText(join('generated', 'print-fonts.css'));
}

/** Directory holding the materialized KaTeX font files. */
export function getKatexFontsDir(): string {
  return assetPath('generated', 'katex-fonts');
}

const FONT_MIME: Partial<Record<FontExtension, string>> = {
  woff2: 'font/woff2',
  ttf: 'font/ttf',
};

/** Result of {@link embedFontUrls}. */
export interface EmbedFontsResult {
  /** Stylesheet text with embedded fonts rewritten to data URIs. */
  css: string;
  /** Number of font files successfully embedded. */
  embedded: number;
  /** Number of font URLs that could not be resolved or read. */
  failed: number;
}

/**
 * Replaces font `url(...)` references in a stylesheet with `data:` URIs by
 * reading the files from the materialized KaTeX fonts directory.
 *
 * This is the Node/bundled counterpart of core's `embedKatexFonts`: it
 * exists because the published CLI has no `node_modules` to resolve the
 * `katex` package from at runtime. Unresolvable URLs are left untouched
 * and counted in `failed`, mirroring the skip-on-failure rule.
 *
 * @param cssText stylesheet text, typically {@link getDocumentCss} output.
 * @param formats font extensions to embed (e.g. `['woff2']` or
 *   `['woff2', 'ttf']`).
 * @returns rewritten CSS plus embed counters.
 */
export async function embedFontUrls(
  cssText: string,
  formats: readonly FontExtension[],
): Promise<EmbedFontsResult> {
  const fontUrls = collectFontUrls(cssText, formats);
  if (fontUrls.length === 0) {
    return { css: cssText, embedded: 0, failed: 0 };
  }

  const fontsDir = getKatexFontsDir();
  let css = cssText;
  let embedded = 0;
  let failed = 0;

  for (const url of fontUrls) {
    // KaTeX URLs look like `fonts/KaTeX_Main-Regular.woff2`; the generated
    // directory stores the files flat, so match by basename.
    const fileName = url.slice(url.lastIndexOf('/') + 1);
    const dot = fileName.lastIndexOf('.');
    const ext = fileName.slice(dot + 1).toLowerCase() as FontExtension;
    const mime = FONT_MIME[ext];
    if (!mime) {
      failed += 1;
      continue;
    }
    try {
      const data = await readFile(join(fontsDir, fileName));
      css = css.split(url).join(
        `data:${mime};base64,${data.toString('base64')}`,
      );
      embedded += 1;
    } catch {
      failed += 1;
    }
  }

  return { css, embedded, failed };
}

/**
 * Shared KaTeX embed step for the HTML and PDF renderers: rewrites font
 * `url()` references to data URIs and records an info diagnostic when
 * some fonts could not be embedded.
 *
 * @param cssText stylesheet text containing KaTeX `url()` references.
 * @param formats font extensions to embed.
 * @param diagnostics format-stage diagnostic list to append to.
 * @returns the {@link EmbedFontsResult} of the embed pass.
 */
export async function embedDocumentFonts(
  cssText: string,
  formats: readonly FontExtension[],
  diagnostics: Diagnostic[],
): Promise<EmbedFontsResult> {
  const result = await embedFontUrls(cssText, formats);
  if (result.failed > 0) {
    diagnostics.push({
      severity: 'info',
      code: 'font-embed',
      message: `${result.failed} KaTeX font(s) could not be embedded`,
    });
  }
  return result;
}

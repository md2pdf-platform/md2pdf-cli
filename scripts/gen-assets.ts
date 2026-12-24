/**
 * Materializes runtime assets into `assets/generated/` (gitignored, packed
 * into the published npm tarball via `prepack`).
 *
 * The published package is a zero-runtime-dependency bundle: vendor CSS and
 * font binaries cannot be resolved through `node_modules` at runtime, so
 * they are copied here at build time and loaded relative to `import.meta.url`.
 *
 * Outputs:
 *   assets/generated/document.css     — getDocumentCss() output, font URLs intact
 *   assets/generated/katex-fonts/     — KaTeX woff2+ttf files for embedFontUrls
 *   assets/generated/print-fonts.css  — @font-face rules with woff2 data URIs
 */

import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDocumentCss } from '@overklassniy/md2pdf-core/node';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const generatedDir = join(root, 'assets', 'generated');
const katexFontsDir = join(generatedDir, 'katex-fonts');

/** Font sources transformed into print-fonts.css: package + weights. */
const PRINT_FONT_SOURCES: ReadonlyArray<{ pkg: string; weights: readonly string[] }> = [
  { pkg: '@fontsource/inter', weights: ['400', '400-italic', '500', '600', '700', '700-italic'] },
  { pkg: '@fontsource/jetbrains-mono', weights: ['400', '400-italic', '700'] },
];

/**
 * Rewrites `url(./files/*.woff2)` references inside a fontsource stylesheet
 * to base64 data URIs and drops the `.woff` fallback entries (WeasyPrint
 * reads woff2 through fontTools; keeping woff would double the asset size).
 */
function embedFontsourceCss(cssPath: string): string {
  let css = readFileSync(cssPath, 'utf8');
  const filesDir = dirname(cssPath);

  css = css.replace(/,\s*url\(\.\/files\/[^)]+\.woff\)\s*format\('woff'\)/g, '');
  css = css.replace(/url\(\.\/files\/([^)]+)\)/g, (_match, file: string) => {
    const data = readFileSync(join(filesDir, 'files', file)).toString('base64');
    return `url(data:font/woff2;base64,${data})`;
  });
  return css;
}

function main(): void {
  mkdirSync(katexFontsDir, { recursive: true });

  writeFileSync(join(generatedDir, 'document.css'), getDocumentCss());

  // KaTeX is a dependency of @overklassniy/md2pdf-core, not of this package,
  // so resolution must be anchored inside the core package (pnpm layout).
  const cliRequire = createRequire(import.meta.url);
  const corePkgJson = cliRequire.resolve('@overklassniy/md2pdf-core/package.json');
  const coreRequire = createRequire(corePkgJson);
  const katexFontsSrc = join(
    dirname(coreRequire.resolve('katex/package.json')),
    'dist',
    'fonts',
  );
  for (const file of readdirSync(katexFontsSrc)) {
    if (file.endsWith('.woff2') || file.endsWith('.ttf')) {
      copyFileSync(join(katexFontsSrc, file), join(katexFontsDir, file));
    }
  }

  const fontCssParts: string[] = [];
  for (const { pkg, weights } of PRINT_FONT_SOURCES) {
    for (const weight of weights) {
      const cssPath = join(root, 'node_modules', pkg, `${weight}.css`);
      fontCssParts.push(`/* ${pkg} ${weight} */\n${embedFontsourceCss(cssPath)}`);
    }
  }
  writeFileSync(join(generatedDir, 'print-fonts.css'), fontCssParts.join('\n'));

  console.log('assets:gen — wrote document.css, print-fonts.css, katex-fonts/');
}

main();

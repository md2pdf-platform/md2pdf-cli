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
 *   assets/generated/print-fonts.css  — @font-face rules with woff data URIs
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

/**
 * Font faces for the PDF font pack: full-coverage woff binaries under
 * `assets/fonts/`. Each file merges every @fontsource unicode-range
 * subset for its weight, so one @font-face covers all scripts.
 * Subset faces cannot be used: WeasyPrint selects a single face per
 * family and weight, so digits, punctuation and Latin glyphs fell out
 * of Cyrillic runs and rendered via fallback fonts or not at all.
 */
const PRINT_FONT_FACES: ReadonlyArray<{
  family: string;
  file: string;
  weight: number;
  style: 'normal' | 'italic';
}> = [
  { family: 'Inter', file: 'inter-400.woff', weight: 400, style: 'normal' },
  { family: 'Inter', file: 'inter-400-italic.woff', weight: 400, style: 'italic' },
  { family: 'Inter', file: 'inter-500.woff', weight: 500, style: 'normal' },
  { family: 'Inter', file: 'inter-600.woff', weight: 600, style: 'normal' },
  { family: 'Inter', file: 'inter-700.woff', weight: 700, style: 'normal' },
  { family: 'Inter', file: 'inter-700-italic.woff', weight: 700, style: 'italic' },
  { family: 'JetBrains Mono', file: 'jetbrains-mono-400.woff', weight: 400, style: 'normal' },
  { family: 'JetBrains Mono', file: 'jetbrains-mono-400-italic.woff', weight: 400, style: 'italic' },
  { family: 'JetBrains Mono', file: 'jetbrains-mono-700.woff', weight: 700, style: 'normal' },
];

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

  const fontsDir = join(root, 'assets', 'fonts');
  const fontCssParts: string[] = [];
  for (const { family, file, weight, style } of PRINT_FONT_FACES) {
    const data = readFileSync(join(fontsDir, file)).toString('base64');
    fontCssParts.push(
      `/* ${family} ${weight}${style === 'italic' ? ' italic' : ''} */\n` +
        '@font-face {\n' +
        `  font-family: '${family}';\n` +
        `  font-style: ${style};\n` +
        `  font-weight: ${weight};\n` +
        '  font-display: swap;\n' +
        `  src: url(data:font/woff;base64,${data}) format('woff');\n` +
        '}',
    );
  }
  writeFileSync(join(generatedDir, 'print-fonts.css'), fontCssParts.join('\n'));

  console.log('assets:gen — wrote document.css, print-fonts.css, katex-fonts/');
}

main();

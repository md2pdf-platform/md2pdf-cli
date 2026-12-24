import type { Diagnostic } from '@overklassniy/md2pdf-core';
import { describe, expect, it } from 'vitest';
import {
  assetPath,
  embedDocumentFonts,
  embedFontUrls,
  getCliBaseCss,
  getDocumentCss,
  getKatexFontsDir,
  getPrintFontsCss,
  getPrintWeasyCss,
  readAssetText,
} from './assets';

describe('assetPath / readAssetText', () => {
  it('resolves committed CSS assets', async () => {
    expect(assetPath('css', 'cli-base.css')).toContain('cli-base.css');
    const base = await getCliBaseCss();
    expect(base.length).toBeGreaterThan(0);
    const weasy = await getPrintWeasyCss();
    expect(weasy).toContain('@page');
  });

  it('reads missing assets as a rejected promise', async () => {
    await expect(readAssetText('nope.css')).rejects.toThrow();
  });
});

describe('generated assets', () => {
  it('document.css is the concatenated vendor stylesheet', async () => {
    const css = await getDocumentCss();
    expect(css.length).toBeGreaterThan(10_000);
    expect(css).toContain('markdown-body');
  });

  it('print-fonts.css carries bundled @font-face rules', async () => {
    const css = await getPrintFontsCss();
    expect(css).toContain('@font-face');
    expect(css).toContain('data:font/woff2;base64,');
  });

  it('katex fonts directory holds woff2 binaries', async () => {
    const { readdir } = await import('node:fs/promises');
    const files = await readdir(getKatexFontsDir());
    expect(files.some((f) => f.endsWith('.woff2'))).toBe(true);
  });
});

describe('embedFontUrls', () => {
  it('returns input unchanged when no font urls exist', async () => {
    const result = await embedFontUrls('body { color: red }', ['woff2']);
    expect(result.css).toBe('body { color: red }');
    expect(result.embedded).toBe(0);
    expect(result.failed).toBe(0);
  });

  it('embeds real KaTeX font urls as data URIs', async () => {
    const css =
      '@font-face{font-family:KaTeX_Main;src:url(fonts/KaTeX_Main-Regular.woff2) format("woff2")}';
    const result = await embedFontUrls(css, ['woff2']);
    expect(result.embedded).toBe(1);
    expect(result.failed).toBe(0);
    expect(result.css).toContain('data:font/woff2;base64,');
    expect(result.css).not.toContain('url(fonts/');
  });

  it('counts unresolvable fonts as failed without throwing', async () => {
    const css = 'src:url(fonts/Does_Not_Exist.woff2)';
    const result = await embedFontUrls(css, ['woff2']);
    expect(result.embedded).toBe(0);
    expect(result.failed).toBe(1);
    expect(result.css).toBe(css);
  });

  it('respects the requested format filter', async () => {
    const css =
      'src:url(fonts/KaTeX_Main-Regular.woff2) src:url(fonts/KaTeX_Main-Regular.ttf)';
    const woff2Only = await embedFontUrls(css, ['woff2']);
    expect(woff2Only.embedded).toBe(1);
    const both = await embedFontUrls(css, ['woff2', 'ttf']);
    expect(both.embedded).toBe(2);
  });
});

describe('embedDocumentFonts', () => {
  it('records an info diagnostic on partial embed failure', async () => {
    const diagnostics: Diagnostic[] = [];
    const css =
      'src:url(fonts/KaTeX_Main-Regular.woff2) src:url(fonts/Ghost.woff2)';
    const result = await embedDocumentFonts(css, ['woff2'], diagnostics);
    expect(result.embedded).toBe(1);
    expect(result.failed).toBe(1);
    expect(diagnostics).toHaveLength(1);
    expect(diagnostics[0].severity).toBe('info');
    expect(diagnostics[0].code).toBe('font-embed');
  });

  it('records nothing on a clean embed', async () => {
    const diagnostics: Diagnostic[] = [];
    const css = 'src:url(fonts/KaTeX_Main-Regular.woff2)';
    const result = await embedDocumentFonts(css, ['woff2'], diagnostics);
    expect(result.failed).toBe(0);
    expect(diagnostics).toHaveLength(0);
  });
});

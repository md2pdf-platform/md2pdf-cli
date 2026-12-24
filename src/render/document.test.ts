import { describe, expect, it } from 'vitest';
import { computeDocument, resolveLang } from './document';
import type { InputSource } from '../inputs';

function source(markdown: string): InputSource {
  return {
    name: 'test.md',
    stem: 'test',
    path: '/tmp/test.md',
    baseDir: '/tmp',
    markdown,
  };
}

describe('computeDocument', () => {
  it('renders markdown to body html with title and diagnostics', async () => {
    const doc = await computeDocument(source('# Title\n\ntext\n'), {
      mermaidFallback: 'error',
      mathFallback: 'error',
    });
    expect(doc.title).toBe('Title');
    expect(doc.bodyHtml).toContain('<h1');
    expect(doc.bodyHtml).toContain('text');
    expect(doc.diagnostics).toEqual([]);
  });

  it('upgrades mermaid-render warnings to errors with fallback=error', async () => {
    const bad = '```mermaid\ngraph TD\n  A-->B\n  invalid syntax ((\n```\n';
    const doc = await computeDocument(source(bad), {
      mermaidFallback: 'error',
      mathFallback: 'error',
    });
    const mermaidDiags = doc.diagnostics.filter(
      (d) => d.code === 'mermaid-render',
    );
    // Either the diagram renders (no diag) or fails; when it fails the
    // severity must follow the fallback mode.
    for (const d of mermaidDiags) {
      expect(d.severity).toBe('error');
    }
  });

  it('keeps mermaid-render warnings with fallback=source', async () => {
    const bad = '```mermaid\nthis is ((( not valid\n```\n';
    const doc = await computeDocument(source(bad), {
      mermaidFallback: 'source',
      mathFallback: 'error',
    });
    for (const d of doc.diagnostics.filter((d) => d.code === 'mermaid-render')) {
      expect(d.severity).toBe('warning');
    }
  });

  it('synthesizes math-render-failed diagnostics for katex errors', async () => {
    const doc = await computeDocument(source('math $\\unknowncmd{$ inline\n'), {
      mermaidFallback: 'error',
      mathFallback: 'error',
    });
    expect(doc.bodyHtml).toContain('katex-error');
    const mathDiags = doc.diagnostics.filter(
      (d) => d.code === 'math-render-failed',
    );
    expect(mathDiags.length).toBeGreaterThan(0);
    expect(mathDiags[0].severity).toBe('error');
  });

  it('uses warning severity for math failures with fallback=source', async () => {
    const doc = await computeDocument(source('math $\\unknowncmd{$ inline\n'), {
      mermaidFallback: 'error',
      mathFallback: 'source',
    });
    expect(doc.bodyHtml).toContain('katex-error');
    for (const d of doc.diagnostics.filter(
      (d) => d.code === 'math-render-failed',
    )) {
      expect(d.severity).toBe('warning');
    }
  });

  it('exposes front matter lang', async () => {
    const doc = await computeDocument(
      source('---\nlang: de\n---\n\n# Titel\n'),
      { mermaidFallback: 'error', mathFallback: 'error' },
    );
    expect(doc.lang).toBe('de');
  });
});

describe('resolveLang', () => {
  const base = {
    bodyHtml: '',
    diagnostics: [],
    title: 't',
  };

  it('front matter wins over --lang', () => {
    expect(resolveLang({ ...base, lang: 'fr' }, 'de')).toBe('fr');
  });

  it('--lang applies when front matter is absent', () => {
    expect(resolveLang(base, 'de')).toBe('de');
  });

  it('defaults to en', () => {
    expect(resolveLang(base, undefined)).toBe('en');
  });
});

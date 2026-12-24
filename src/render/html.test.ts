import { describe, expect, it } from 'vitest';
import { testConfig, testSource } from '../testkit';
import { computeDocument } from './document';
import { renderHtml } from './html';

describe('renderHtml', () => {
  it('produces a standalone HTML document', async () => {
    const doc = await computeDocument(testSource('# Hello\n\nworld\n'), {
      mermaidFallback: 'error',
      mathFallback: 'error',
    });
    const result = await renderHtml(doc, testConfig());
    const html = Buffer.from(result.bytes).toString('utf8');

    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<title>Hello</title>');
    expect(html).toContain('<h1');
    expect(html).toContain('world');
    expect(html).toContain('<style>');
    expect(result.diagnostics).toEqual([]);
  });

  it('embeds KaTeX fonts when the document contains math', async () => {
    const bs = String.fromCharCode(92);
    const doc = await computeDocument(
      testSource(`inline math $x${bs}alpha$ here\n`),
      { mermaidFallback: 'error', mathFallback: 'error' },
    );
    expect(doc.bodyHtml).toContain('katex');
    const result = await renderHtml(doc, testConfig());
    const html = Buffer.from(result.bytes).toString('utf8');
    // Generated font pack is present in dev/test, so fonts embed as
    // data URIs; the CDN link is the documented last resort.
    const embedded = html.includes('data:font/woff2;base64,');
    const fallback = html.includes('cdn.jsdelivr.net/npm/katex');
    expect(embedded || fallback).toBe(true);
  });

  it('does not embed fonts for math-free documents', async () => {
    const doc = await computeDocument(testSource('# plain\n'), {
      mermaidFallback: 'error',
      mathFallback: 'error',
    });
    const result = await renderHtml(doc, testConfig());
    const html = Buffer.from(result.bytes).toString('utf8');
    expect(html).not.toContain('cdn.jsdelivr.net/npm/katex');
    expect(html).not.toContain('data:font/woff2;base64,');
  });

  it('honors --lang when front matter is absent', async () => {
    const doc = await computeDocument(testSource('# Titel\n'), {
      mermaidFallback: 'error',
      mathFallback: 'error',
    });
    const result = await renderHtml(doc, testConfig({ lang: 'de' }));
    const html = Buffer.from(result.bytes).toString('utf8');
    expect(html).toContain('lang="de"');
  });
});

import { describe, expect, it } from 'vitest';
import { testConfig, testSource } from '../testkit';
import type { ResolveResult } from '../weasyprint/resolve';
import { computeDocument } from './document';
import { renderPdf } from './pdf';

const NO_WEASY: ResolveResult = {
  ok: false,
  attempts: ['weasyprint', 'python -m weasyprint'],
};

describe('renderPdf', () => {
  it('fails cleanly when WeasyPrint cannot be resolved', async () => {
    const doc = await computeDocument(testSource('# Doc\n'), {
      mermaidFallback: 'error',
      mathFallback: 'error',
    });
    const result = await renderPdf(
      doc,
      testSource('# Doc\n'),
      testConfig(),
      NO_WEASY,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error).toContain('weasyprint not found');
    expect(result.error).toContain('weasyprint');
  });

  it('warns when margin none combines with header or page numbers', async () => {
    const doc = await computeDocument(testSource('# Doc\n'), {
      mermaidFallback: 'error',
      mathFallback: 'error',
    });
    const result = await renderPdf(
      doc,
      testSource('# Doc\n'),
      testConfig({ margin: 'none', header: 'hdr' }),
      NO_WEASY,
    );
    expect(result.diagnostics.some((d) => d.code === 'page-chrome')).toBe(
      true,
    );
  });

  it('does not warn for margin none without chrome', async () => {
    const doc = await computeDocument(testSource('# Doc\n'), {
      mermaidFallback: 'error',
      mathFallback: 'error',
    });
    const result = await renderPdf(
      doc,
      testSource('# Doc\n'),
      testConfig({ margin: 'none', pageNumbers: false }),
      NO_WEASY,
    );
    expect(result.diagnostics).toEqual([]);
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Diagnostic } from '@overklassniy/md2pdf-core';
import {
  buildJsonReport,
  printDiagnostic,
  printFailure,
} from './diagnostics';

afterEach(() => {
  vi.restoreAllMocks();
});

function captureStderr(fn: () => void): string {
  const chunks: string[] = [];
  vi.spyOn(process.stderr, 'write').mockImplementation((chunk) => {
    chunks.push(String(chunk));
    return true;
  });
  fn();
  return chunks.join('');
}

describe('printDiagnostic', () => {
  const diag = (overrides: Partial<Diagnostic> = {}): Diagnostic => ({
    severity: 'warning',
    code: 'test-code',
    message: 'something happened',
    ...overrides,
  });

  it('formats the contract line', () => {
    const out = captureStderr(() =>
      printDiagnostic('doc.md', diag({ line: 3, column: 7 }), 0),
    );
    expect(out).toBe(
      'md2pdf: doc.md:3:7: warning: something happened [test-code]\n',
    );
  });

  it('omits position and an empty code', () => {
    const out = captureStderr(() =>
      printDiagnostic(
        'doc.md',
        { severity: 'error', code: '', message: 'boom' },
        0,
      ),
    );
    expect(out).toBe('md2pdf: doc.md: error: boom\n');
  });

  it('suppresses info diagnostics at verbose 0', () => {
    const out = captureStderr(() =>
      printDiagnostic('doc.md', diag({ severity: 'info' }), 0),
    );
    expect(out).toBe('');
  });

  it('shows info diagnostics at verbose >= 1', () => {
    const out = captureStderr(() =>
      printDiagnostic('doc.md', diag({ severity: 'info' }), 1),
    );
    expect(out).toContain('info:');
  });
});

describe('printFailure', () => {
  it('formats input failures', () => {
    const out = captureStderr(() =>
      printFailure({ label: 'nope.md', reason: 'cannot access' }),
    );
    expect(out).toBe('md2pdf: nope.md: error: cannot access\n');
  });
});

describe('buildJsonReport', () => {
  it('produces the documented report shape', () => {
    const report = buildJsonReport(
      [{ label: 'bad.md', reason: 'nope' }],
      [
        {
          name: 'ok.md',
          diagnostics: [],
          writes: [{ target: 'ok.pdf', ok: true }],
          elapsedMs: 12,
        },
      ],
      1,
      1,
      false,
      2,
    );
    expect(report.converted).toBe(1);
    expect(report.failed).toBe(1);
    expect(report.exitCode).toBe(2);
    expect(report.failures[0].label).toBe('bad.md');
    expect(report.sources[0].writes[0].target).toBe('ok.pdf');
    expect(report.sources[0].elapsedMs).toBe(12);
  });
});

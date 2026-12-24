import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  resetWeasyPrintCache,
  resolveWeasyPrint,
  type ResolveResult,
} from './resolve';

beforeEach(() => {
  resetWeasyPrintCache();
});

afterEach(() => {
  resetWeasyPrintCache();
});

/** `node --version` exits 0, so the node binary doubles as a fake probe. */
const FAKE = process.execPath;

describe('resolveWeasyPrint', () => {
  it('resolves --weasyprint-bin override first', async () => {
    const result = await resolveWeasyPrint(FAKE, {});
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.command.command).toBe(FAKE);
    expect(result.command.display).toBe(FAKE);
    expect(result.command.version).toBeTruthy();
  });

  it('resolves MD2PDF_WEASYPRINT when no override is given', async () => {
    const result = await resolveWeasyPrint(undefined, {
      MD2PDF_WEASYPRINT: FAKE,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.command.display).toBe(FAKE);
  });

  it('falls through a failing override to later candidates', async () => {
    const result = await resolveWeasyPrint('definitely-not-a-binary-xyz', {
      MD2PDF_WEASYPRINT: FAKE,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.command.display).toBe(FAKE);
  });

  it('returns probe attempts when nothing resolves', async () => {
    // Point every candidate at a guaranteed failure by overriding with a
    // bogus path and scrubbing the env var; PATH/python probes depend on
    // the host, so only assert the shape here.
    const result: ResolveResult = await resolveWeasyPrint(
      'definitely-not-a-binary-xyz',
      {},
    );
    if (!result.ok) {
      expect(result.attempts.length).toBeGreaterThan(0);
      expect(result.attempts[0]).toBe('definitely-not-a-binary-xyz');
    }
  });

  it('caches the resolution for the process lifetime', async () => {
    const first = await resolveWeasyPrint(FAKE, {});
    const second = await resolveWeasyPrint('other-path', {});
    expect(first).toEqual(second);
  });
});

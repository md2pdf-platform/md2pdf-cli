import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { WeasyPrintCommand } from './resolve';
import { isPdfFile, runWeasyPrint } from './runner';

let workDir: string;

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'md2pdf-runner-'));
});

afterEach(async () => {
  await rm(workDir, { recursive: true, force: true });
});

describe('isPdfFile', () => {
  it('accepts a file starting with %PDF-', async () => {
    const file = join(workDir, 'ok.pdf');
    await writeFile(file, Buffer.from('%PDF-1.7 fake'));
    expect(await isPdfFile(file)).toBe(true);
  });

  it('rejects non-PDF content', async () => {
    const file = join(workDir, 'no.pdf');
    await writeFile(file, '<html>not a pdf</html>');
    expect(await isPdfFile(file)).toBe(false);
  });

  it('rejects missing files', async () => {
    expect(await isPdfFile(join(workDir, 'missing.pdf'))).toBe(false);
  });
});

describe('runWeasyPrint', () => {
  const options = () => ({
    inputPath: join(workDir, 'in.html'),
    outputPath: join(workDir, 'out.pdf'),
    baseUrl: 'file:///',
    timeoutMs: 10_000,
  });

  it('reports failure for a command that cannot run', async () => {
    const command: WeasyPrintCommand = {
      command: 'definitely-not-a-binary-xyz',
      prefixArgs: [],
      display: 'fake',
    };
    await writeFile(options().inputPath, '<p>x</p>');
    const result = await runWeasyPrint(command, options());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain('weasyprint');
    expect(result.timedOut).toBe(false);
  });

  it('reports failure when the binary exits non-zero', async () => {
    // `node` exists everywhere; its argument layout makes it exit non-zero
    // deterministically (it tries to execute the HTML as a script).
    const command: WeasyPrintCommand = {
      command: process.execPath,
      prefixArgs: [],
      display: 'node',
    };
    await writeFile(options().inputPath, '<p>x</p>');
    const result = await runWeasyPrint(command, options());
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.message).toContain('weasyprint exited with code');
  });

  it('does not leak the temp input into the result', async () => {
    const input = options().inputPath;
    await writeFile(input, '<p>x</p>');
    const command: WeasyPrintCommand = {
      command: process.execPath,
      prefixArgs: [],
      display: 'node',
    };
    await runWeasyPrint(command, options());
    // The input file is owned by the caller; the runner must not delete it.
    expect(await readFile(input, 'utf8')).toBe('<p>x</p>');
  });
});

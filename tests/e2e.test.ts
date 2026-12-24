/**
 * End-to-end contract tests: spawn the real CLI (`src/bin.ts` via tsx)
 * and assert the documented exit codes, stream separation, batch
 * semantics, and output planning of docs/cli.md.
 *
 * PDF-positive cases are skipped when no WeasyPrint binary resolves —
 * set MD2PDF_WEASYPRINT (or put `weasyprint` on PATH) to enable them.
 */

import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execa } from 'execa';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveWeasyPrint } from '../src/weasyprint/resolve';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = join(root, 'src', 'bin.ts');

let workDir: string;
// Resolved at collection time so describe.skipIf sees the real value.
const weasy = await resolveWeasyPrint();
const weasyAvailable = weasy.ok;

interface CliResult {
  code: number;
  stdout: string;
  stderr: string;
}

async function cli(
  args: string[],
  options: { input?: string } = {},
): Promise<CliResult> {
  const result = await execa(
    process.execPath,
    ['--import', 'tsx', BIN, ...args],
    {
      cwd: root,
      reject: false,
      // Immediate EOF when no payload is provided: a CLI that unexpectedly
      // reads stdin fails fast instead of hanging until the timeout.
      input: options.input ?? '',
      timeout: 60_000,
    },
  );
  return {
    code: result.exitCode ?? -1,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

async function writeFixture(rel: string, content: string | Buffer): Promise<string> {
  const path = join(workDir, rel);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
  return path;
}

beforeAll(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'md2pdf-e2e-'));
});

afterAll(async () => {
  await rm(workDir, { recursive: true, force: true });
});

describe('meta commands', () => {
  it('--version exits 0', async () => {
    const r = await cli(['--version']);
    expect(r.code).toBe(0);
    expect(r.stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('--help exits 0 and lists contract flags', async () => {
    const r = await cli(['--help']);
    expect(r.code).toBe(0);
    for (const flag of [
      '--output',
      '--to',
      '--margin',
      '--mermaid-fallback',
      '--math-fallback',
      '--weasyprint-bin',
      '--timeout',
      '--report-json',
    ]) {
      expect(r.stdout).toContain(flag);
    }
  });

  it('unknown option exits 4', async () => {
    const r = await cli(['--definitely-not-a-flag']);
    expect(r.code).toBe(4);
  });

  it('completions prints a script for each shell', async () => {
    for (const shell of ['bash', 'zsh', 'fish', 'powershell', 'elvish']) {
      const r = await cli(['completions', shell]);
      expect(r.code).toBe(0);
      expect(r.stdout).toContain('md2pdf');
    }
  });

  it('completions rejects an unknown shell with exit 4', async () => {
    const r = await cli(['completions', 'nushell']);
    expect(r.code).toBe(4);
  });

  it('doctor exits 0 when WeasyPrint resolves via node probe', async () => {
    // `node --version` answers the probe, exercising the happy path
    // deterministically on any machine.
    const r = await cli(['doctor', '--weasyprint-bin', process.execPath]);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('weasyprint');
  });
});

describe('html output', () => {
  it('writes beside the input by default', async () => {
    const md = await writeFixture('doc.md', '# Hello\n\nworld\n');
    const outHtml = join(workDir, 'doc.html');
    await rm(outHtml, { force: true });
    const r = await cli(['-t', 'html', md]);
    expect(r.code).toBe(0);
    expect(r.stderr).toContain('wrote');
    expect(r.stderr).toContain('1 input converted, 0 failed');
    const html = await readFile(outHtml, 'utf8');
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('<title>Hello</title>');
  });

  it('writes payload to stdout and diagnostics to stderr', async () => {
    const r = await cli(['-t', 'html', '-o', '-'], { input: '# piped\n' });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('<!doctype html>');
    expect(r.stdout).toContain('piped');
    expect(r.stderr).not.toContain('<!doctype html>');
    expect(r.stderr).toContain('wrote stdout');
  });

  it('reads stdin when no input is given', async () => {
    const r = await cli(['-t', 'html', '-o', '-'], { input: '# noargs\n' });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain('noargs');
  });

  it('-q suppresses progress and summary', async () => {
    const md = await writeFixture('quiet.md', '# q\n');
    const r = await cli(['-t', 'html', '-q', md]);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe('');
  });
});

describe('input handling contract', () => {
  it('empty glob is a usage error (exit 4)', async () => {
    const r = await cli([join(workDir, '*.zzz')]);
    expect(r.code).toBe(4);
    expect(r.stderr).toContain('matched no files');
  });

  it('missing file is a total failure (exit 3)', async () => {
    const r = await cli([join(workDir, 'nope.md')]);
    expect(r.code).toBe(3);
    expect(r.stderr).toContain('cannot access');
    expect(r.stderr).toContain('0 inputs converted, 1 failed');
  });

  it('mixed batch is a partial failure (exit 2)', async () => {
    const good = await writeFixture('batch/good.md', '# ok\n');
    const r = await cli(['-t', 'html', good, join(workDir, 'missing.md')]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('1 input converted, 1 failed');
    await expect(readFile(join(workDir, 'batch', 'good.html'), 'utf8')).resolves.toContain('ok');
  });

  it('glob expansion converts every match', async () => {
    await writeFixture('glob/a.md', '# A\n');
    await writeFixture('glob/b.md', '# B\n');
    const r = await cli(['-t', 'html', join(workDir, 'glob', '*.md')]);
    expect(r.code).toBe(0);
    expect(r.stderr).toContain('2 inputs converted, 0 failed');
    await expect(readFile(join(workDir, 'glob', 'a.html'), 'utf8')).resolves.toBeTruthy();
    await expect(readFile(join(workDir, 'glob', 'b.html'), 'utf8')).resolves.toBeTruthy();
  });
});

describe('output planning contract', () => {
  it('-o existing file with multiple inputs is a usage error (exit 4)', async () => {
    const a = await writeFixture('multi/a.md', '# a\n');
    const b = await writeFixture('multi/b.md', '# b\n');
    // A nonexistent -o is a directory to create; only an existing FILE
    // conflicts with multi-input output.
    const target = join(workDir, 'one.html');
    await writeFile(target, 'occupied');
    const r = await cli(['-t', 'html', '-o', target, a, b]);
    expect(r.code).toBe(4);
  });

  it('output collision inside one run fails the loser (exit 2)', async () => {
    // Same stem 'x' in different dirs -> same target name in -o dir.
    const a = await writeFixture('collide/p/x.md', '# A\n');
    const b = await writeFixture('collide/q/x.md', '# B\n');
    const outDir = join(workDir, 'collide-out');
    const r = await cli(['-t', 'html', '-o', outDir, a, b]);
    expect(r.code).toBe(2);
    expect(r.stderr).toContain('collision');
    const files = await readdir(outDir);
    expect(files).toEqual(['x.html']);
  });

  it('existing output is refused without --force (exit 3), overwritten with it (exit 0)', async () => {
    const md = await writeFixture('force/doc.md', '# v1\n');
    const target = join(workDir, 'force', 'doc.html');
    const first = await cli(['-t', 'html', '-o', target, md]);
    expect(first.code).toBe(0);

    await writeFixture('force/doc.md', '# v2\n');
    const refused = await cli(['-t', 'html', '-o', target, md]);
    expect(refused.code).toBe(3);
    expect(refused.stderr).toContain('output exists');

    const forced = await cli(['-t', 'html', '-o', target, '--force', md]);
    expect(forced.code).toBe(0);
    expect(await readFile(target, 'utf8')).toContain('v2');
  });

  it('self-overwrite is refused even with --force (exit 3)', async () => {
    const md = await writeFixture('self/doc.md', '# self\n');
    const r = await cli(['-t', 'html', '-o', md, '--force', md]);
    expect(r.code).toBe(3);
    expect(r.stderr).toContain('refusing to overwrite input');
  });

  it('--report-json appends a parseable report to stderr', async () => {
    const md = await writeFixture('report/doc.md', '# r\n');
    const r = await cli(['-t', 'html', '--report-json', md]);
    expect(r.code).toBe(0);
    const jsonStart = r.stderr.indexOf('{');
    expect(jsonStart).toBeGreaterThanOrEqual(0);
    const report = JSON.parse(r.stderr.slice(jsonStart));
    expect(report.converted).toBe(1);
    expect(report.failed).toBe(0);
    expect(report.exitCode).toBe(0);
    expect(report.sources[0].name).toContain('doc.md');
  });
});

describe.skipIf(!weasyAvailable)('pdf output (weasyprint available)', () => {
  it('produces a valid PDF beside the input', async () => {
    const md = await writeFixture('pdf/doc.md', '# PDF doc\n\nbody text\n');
    const outPdf = join(workDir, 'pdf', 'doc.pdf');
    const r = await cli(['-t', 'pdf', md]);
    expect(r.code).toBe(0);
    const bytes = await readFile(outPdf);
    expect(bytes.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('streams PDF bytes to stdout with -o -', async () => {
    const r = await execa(
      process.execPath,
      ['--import', 'tsx', BIN, '-t', 'pdf', '-o', '-', '-'],
      {
        cwd: root,
        reject: false,
        input: '# streamed\n',
        timeout: 60_000,
        encoding: 'buffer',
      },
    );
    expect(r.exitCode).toBe(0);
    expect(Buffer.from(r.stdout).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('--to both writes pdf and html', async () => {
    const md = await writeFixture('both/doc.md', '# both\n');
    const outDir = join(workDir, 'both-out');
    const r = await cli(['-t', 'both', '-o', outDir, md]);
    expect(r.code).toBe(0);
    const pdf = await readFile(join(outDir, 'doc.pdf'));
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const html = await readFile(join(outDir, 'doc.html'), 'utf8');
    expect(html).toContain('<!doctype html>');
  });
});

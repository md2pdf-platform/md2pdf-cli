import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isStdin, resolveInputs, type ResolveDeps } from './inputs';

let workDir: string;

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'md2pdf-inputs-'));
});

afterEach(async () => {
  const { rm } = await import('node:fs/promises');
  await rm(workDir, { recursive: true, force: true });
});

const stdinDeps = (text: string): ResolveDeps => ({
  readStdin: async () => new TextEncoder().encode(text),
  cwd: workDir,
});

describe('resolveInputs', () => {
  it('reads stdin when no arguments are given', async () => {
    const out = await resolveInputs([], 1024, stdinDeps('# hi\n'));
    expect(out.failures).toEqual([]);
    expect(out.sources).toHaveLength(1);
    expect(isStdin(out.sources[0])).toBe(true);
    expect(out.sources[0].name).toBe('<stdin>');
    expect(out.sources[0].markdown).toBe('# hi\n');
    expect(out.sources[0].stem).toBe('stdin');
  });

  it('reads stdin for a single "-" argument', async () => {
    const out = await resolveInputs(['-'], 1024, stdinDeps('x'));
    expect(out.sources).toHaveLength(1);
    expect(isStdin(out.sources[0])).toBe(true);
  });

  it('fails a repeated "-" without consuming stdin twice', async () => {
    let reads = 0;
    const deps: ResolveDeps = {
      readStdin: async () => {
        reads += 1;
        return new TextEncoder().encode('x');
      },
      cwd: workDir,
    };
    const out = await resolveInputs(['-', '-'], 1024, deps);
    expect(reads).toBe(1);
    expect(out.sources).toHaveLength(1);
    expect(out.failures).toHaveLength(1);
    expect(out.failures[0].reason).toContain('stdin already consumed');
  });

  it('reads a plain file with stem and baseDir', async () => {
    const dir = join(workDir, 'docs');
    await mkdir(dir);
    const file = join(dir, 'report.md');
    await writeFile(file, '# R\n', 'utf8');
    const out = await resolveInputs([file], 1024, { cwd: workDir });
    expect(out.failures).toEqual([]);
    expect(out.sources[0].stem).toBe('report');
    expect(out.sources[0].baseDir).toBe(dir);
    expect(out.sources[0].markdown).toBe('# R\n');
  });

  it('strips a leading BOM', async () => {
    const file = join(workDir, 'bom.md');
    const bom = Buffer.from([0xef, 0xbb, 0xbf]);
    await writeFile(file, Buffer.concat([bom, Buffer.from('# T\n', 'utf8')]));
    const out = await resolveInputs([file], 1024, { cwd: workDir });
    expect(out.sources[0].markdown).toBe('# T\n');
  });

  it('rejects invalid UTF-8', async () => {
    const file = join(workDir, 'bad.md');
    await writeFile(file, Buffer.from([0xff, 0xfe, 0x41]));
    const out = await resolveInputs([file], 1024, { cwd: workDir });
    expect(out.sources).toHaveLength(0);
    expect(out.failures[0].reason).toContain('not valid UTF-8');
  });

  it('rejects oversized files via metadata pre-check', async () => {
    const file = join(workDir, 'big.md');
    await writeFile(file, 'x'.repeat(100));
    const out = await resolveInputs([file], 50, { cwd: workDir });
    expect(out.sources).toHaveLength(0);
    expect(out.failures[0].reason).toContain('exceeds --max-input-size');
  });

  it('rejects oversized stdin via post-read check', async () => {
    const out = await resolveInputs([], 3, stdinDeps('abcdef'));
    expect(out.sources).toHaveLength(0);
    expect(out.failures[0].reason).toContain('exceeds --max-input-size');
  });

  it('fails missing paths without aborting the batch', async () => {
    const file = join(workDir, 'ok.md');
    await writeFile(file, '# ok\n');
    const out = await resolveInputs(
      [join(workDir, 'nope.md'), file],
      1024,
      { cwd: workDir },
    );
    expect(out.sources).toHaveLength(1);
    expect(out.failures).toHaveLength(1);
    expect(out.failures[0].reason).toContain('cannot access');
  });

  it('fails directories as inputs', async () => {
    const dir = join(workDir, 'adir');
    await mkdir(dir);
    const out = await resolveInputs([dir], 1024, { cwd: workDir });
    expect(out.sources).toHaveLength(0);
    expect(out.failures[0].reason).toContain('is a directory');
  });

  it('expands glob patterns into sorted file inputs', async () => {
    await writeFile(join(workDir, 'b.md'), '# b\n');
    await writeFile(join(workDir, 'a.md'), '# a\n');
    await mkdir(join(workDir, 'sub'));
    await writeFile(join(workDir, 'sub', 'c.md'), '# c\n');
    const out = await resolveInputs(['*.md'], 1024, { cwd: workDir });
    expect(out.failures).toEqual([]);
    expect(out.sources.map((s) => s.stem)).toEqual(['a', 'b']);
  });

  it('expands recursive globs', async () => {
    await mkdir(join(workDir, 'sub'));
    await writeFile(join(workDir, 'sub', 'c.md'), '# c\n');
    const out = await resolveInputs(['**/*.md'], 1024, { cwd: workDir });
    expect(out.sources.map((s) => s.stem)).toEqual(['c']);
  });

  it('fails a glob that matches nothing as a usage error', async () => {
    const out = await resolveInputs(['*.zzz'], 1024, { cwd: workDir });
    expect(out.sources).toHaveLength(0);
    expect(out.failures[0].reason).toContain('matched no files');
    expect(out.failures[0].usage).toBe(true);
  });

  it('skips directories matched by globs', async () => {
    await mkdir(join(workDir, 'onlydir'));
    const out = await resolveInputs(['*'], 1024, { cwd: workDir });
    // `onlydir` is a directory: skipped, so the glob matched no files.
    expect(out.sources).toHaveLength(0);
    expect(out.failures[0].reason).toContain('matched no files');
    expect(out.failures[0].usage).toBe(true);
  });
});

import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { InputSource } from './inputs';
import { planOutputs, writeAtomic } from './outputs';

let workDir: string;

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'md2pdf-outputs-'));
});

afterEach(async () => {
  const { rm } = await import('node:fs/promises');
  await rm(workDir, { recursive: true, force: true });
});

function fileSource(name: string, stem = 'doc'): InputSource {
  return {
    name,
    stem,
    path: join(workDir, `${stem}.md`),
    baseDir: workDir,
    markdown: '# x\n',
  };
}

function stdinSource(): InputSource {
  return { name: '<stdin>', stem: 'stdin', baseDir: workDir, markdown: '# x\n' };
}

describe('planOutputs', () => {
  it('plans beside-input outputs when -o is absent', async () => {
    const src = fileSource('a.md', 'a');
    const planned = await planOutputs([src], ['pdf'], undefined, false);
    expect(Array.isArray(planned)).toBe(true);
    if (!Array.isArray(planned)) return;
    expect(planned).toHaveLength(1);
    expect(planned[0].target).toEqual({
      kind: 'file',
      path: join(workDir, 'a.pdf'),
    });
  });

  it('plans one output per format for --to both', async () => {
    const src = fileSource('a.md', 'a');
    const planned = await planOutputs(
      [src],
      ['pdf', 'html'],
      join(workDir, 'out'),
      false,
    );
    expect(Array.isArray(planned)).toBe(true);
    if (!Array.isArray(planned)) return;
    expect(planned.map((p) => p.format)).toEqual(['pdf', 'html']);
    expect(planned[0].target).toMatchObject({
      path: join(workDir, 'out', 'a.pdf'),
    });
    expect(planned[1].target).toMatchObject({
      path: join(workDir, 'out', 'a.html'),
    });
  });

  it('creates a missing -o directory for batch output', async () => {
    const dir = join(workDir, 'newdir');
    const planned = await planOutputs(
      [fileSource('a.md', 'a'), fileSource('b.md', 'b')],
      ['html'],
      dir,
      false,
    );
    expect(Array.isArray(planned)).toBe(true);
    await expect(stat(dir)).resolves.toBeTruthy();
  });

  it('treats -o as a file for single input + single format', async () => {
    const planned = await planOutputs(
      [fileSource('a.md', 'a')],
      ['pdf'],
      join(workDir, 'custom-name.pdf'),
      false,
    );
    expect(Array.isArray(planned)).toBe(true);
    if (!Array.isArray(planned)) return;
    expect(planned[0].target).toEqual({
      kind: 'file',
      path: join(workDir, 'custom-name.pdf'),
    });
  });

  it('rejects -o file with multiple inputs', async () => {
    const existing = join(workDir, 'exists.pdf');
    await writeFile(existing, 'x');
    const planned = await planOutputs(
      [fileSource('a.md', 'a'), fileSource('b.md', 'b')],
      ['pdf'],
      existing,
      false,
    );
    expect(Array.isArray(planned)).toBe(false);
    if (Array.isArray(planned)) return;
    expect(planned.kind).toBe('usage');
  });

  it('routes -o - to stdout for a single input + format', async () => {
    const planned = await planOutputs(
      [fileSource('a.md', 'a')],
      ['pdf'],
      '-',
      false,
    );
    expect(Array.isArray(planned)).toBe(true);
    if (!Array.isArray(planned)) return;
    expect(planned[0].target).toEqual({ kind: 'stdout' });
  });

  it('rejects -o - for --to both', async () => {
    const planned = await planOutputs(
      [fileSource('a.md', 'a')],
      ['pdf', 'html'],
      '-',
      false,
    );
    expect(Array.isArray(planned)).toBe(false);
    if (Array.isArray(planned)) return;
    expect(planned.kind).toBe('usage');
    expect(planned.message).toContain('cannot write to stdout');
  });

  it('rejects -o - for multiple inputs', async () => {
    const planned = await planOutputs(
      [fileSource('a.md', 'a'), fileSource('b.md', 'b')],
      ['pdf'],
      '-',
      false,
    );
    expect(Array.isArray(planned)).toBe(false);
  });

  it('routes stdin without -o to stdout for a single format', async () => {
    const planned = await planOutputs([stdinSource()], ['pdf'], undefined, false);
    expect(Array.isArray(planned)).toBe(true);
    if (!Array.isArray(planned)) return;
    expect(planned[0].target).toEqual({ kind: 'stdout' });
  });

  it('rejects stdin without -o for --to both', async () => {
    const planned = await planOutputs(
      [stdinSource()],
      ['pdf', 'html'],
      undefined,
      false,
    );
    expect(Array.isArray(planned)).toBe(false);
    if (Array.isArray(planned)) return;
    expect(planned.kind).toBe('usage');
  });

  it('blocks outputs that already exist without --force', async () => {
    const out = join(workDir, 'a.pdf');
    await writeFile(out, 'old');
    const planned = await planOutputs(
      [fileSource('a.md', 'a')],
      ['pdf'],
      out,
      false,
    );
    expect(Array.isArray(planned)).toBe(true);
    if (!Array.isArray(planned)) return;
    expect(planned[0].blocked).toContain('output exists');
  });

  it('allows existing outputs with --force', async () => {
    const out = join(workDir, 'a.pdf');
    await writeFile(out, 'old');
    const planned = await planOutputs(
      [fileSource('a.md', 'a')],
      ['pdf'],
      out,
      true,
    );
    expect(Array.isArray(planned)).toBe(true);
    if (!Array.isArray(planned)) return;
    expect(planned[0].blocked).toBeUndefined();
  });

  it('blocks self-overwrite even with --force', async () => {
    const src = fileSource('self.md', 'self');
    src.path = join(workDir, 'self.md');
    await writeFile(src.path, '# self\n');
    const planned = await planOutputs(
      [src],
      ['html'],
      src.path,
      true,
    );
    expect(Array.isArray(planned)).toBe(true);
    if (!Array.isArray(planned)) return;
    expect(planned[0].blocked).toContain('refusing to overwrite input');
  });

  it('blocks intra-run output collisions', async () => {
    const dir = join(workDir, 'out');
    const a = fileSource('x/a.md', 'same');
    const b = fileSource('y/b.md', 'same');
    a.path = join(workDir, 'x', 'a.md');
    b.path = join(workDir, 'y', 'b.md');
    const planned = await planOutputs([a, b], ['html'], dir, false);
    expect(Array.isArray(planned)).toBe(true);
    if (!Array.isArray(planned)) return;
    const blocked = planned.filter((p) => p.blocked !== undefined);
    expect(blocked).toHaveLength(1);
    expect(blocked[0].blocked).toContain('output collision');
  });
});

describe('writeAtomic', () => {
  it('writes bytes atomically', async () => {
    const target = join(workDir, 'out.bin');
    await writeAtomic(target, new TextEncoder().encode('payload'), false);
    expect(await readFile(target, 'utf8')).toBe('payload');
  });

  it('refuses to overwrite without force', async () => {
    const target = join(workDir, 'out.bin');
    await writeFile(target, 'old');
    await expect(
      writeAtomic(target, new TextEncoder().encode('new'), false),
    ).rejects.toThrow('output exists');
    expect(await readFile(target, 'utf8')).toBe('old');
  });

  it('overwrites with force', async () => {
    const target = join(workDir, 'out.bin');
    await writeFile(target, 'old');
    await writeAtomic(target, new TextEncoder().encode('new'), true);
    expect(await readFile(target, 'utf8')).toBe('new');
  });

  it('leaves no temp files behind', async () => {
    const target = join(workDir, 'out.bin');
    await writeAtomic(target, new TextEncoder().encode('x'), false);
    const { readdir } = await import('node:fs/promises');
    const entries = await readdir(workDir);
    expect(entries.filter((e) => e.includes('.tmp'))).toEqual([]);
  });
});

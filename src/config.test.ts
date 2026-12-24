import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAX_INPUT_SIZE,
  formatsFor,
  parseSize,
  workerCount,
} from './config';

describe('parseSize', () => {
  it('accepts plain integers as bytes', () => {
    expect(parseSize('1024')).toBe(1024);
    expect(parseSize('0')).toBe(0);
  });

  it('accepts K/M/G suffixes as powers of 1024', () => {
    expect(parseSize('64MiB')).toBe(64 << 20);
    expect(parseSize('10mb')).toBe(10 << 20);
    expect(parseSize('1G')).toBe(1 << 30);
    expect(parseSize('2k')).toBe(2048);
    expect(parseSize('3KB')).toBe(3 << 10);
  });

  it('accepts bare B suffix', () => {
    expect(parseSize('512B')).toBe(512);
    expect(parseSize('512b')).toBe(512);
  });

  it('rejects invalid values', () => {
    expect(() => parseSize('-5')).toThrow();
    expect(() => parseSize('1.5M')).toThrow();
    expect(() => parseSize('10XB')).toThrow();
    expect(() => parseSize('abc')).toThrow();
    expect(() => parseSize('')).toThrow();
  });
});

describe('formatsFor', () => {
  it('maps --to values to ordered formats', () => {
    expect(formatsFor('pdf')).toEqual(['pdf']);
    expect(formatsFor('html')).toEqual(['html']);
    expect(formatsFor('both')).toEqual(['pdf', 'html']);
  });
});

describe('workerCount', () => {
  it('defaults to min(cpus, 8)', () => {
    expect(workerCount(undefined, 100, 4)).toBe(4);
    expect(workerCount(undefined, 100, 32)).toBe(8);
  });

  it('honors explicit jobs', () => {
    expect(workerCount(2, 100, 8)).toBe(2);
    expect(workerCount(16, 100, 8)).toBe(16);
  });

  it('clamps to input count and minimum 1', () => {
    expect(workerCount(undefined, 2, 8)).toBe(2);
    expect(workerCount(4, 1, 8)).toBe(1);
    expect(workerCount(0, 5, 8)).toBe(1);
  });
});

describe('constants', () => {
  it('default input cap is 64 MiB', () => {
    expect(DEFAULT_MAX_INPUT_SIZE).toBe(64 * 1024 * 1024);
  });
});

/**
 * Shared fixtures for unit tests. Not part of the shipped bundle:
 * nothing in `src/` production code imports this module.
 */

import type { CliConfig } from './config';
import type { InputSource } from './inputs';

/** A valid {@link CliConfig} with every field defaulted. */
export function testConfig(overrides: Partial<CliConfig> = {}): CliConfig {
  return {
    formats: ['pdf'],
    format: 'A4',
    orientation: 'portrait',
    margin: 'normal',
    pageNumbers: true,
    mermaidFallback: 'error',
    mathFallback: 'error',
    fetchImages: false,
    maxInputSize: 64 * 1024 * 1024,
    force: false,
    quiet: false,
    verbose: 0,
    timeoutMs: 120_000,
    reportJson: false,
    ...overrides,
  };
}

/** A filesystem-backed {@link InputSource} for render tests. */
export function testSource(
  markdown: string,
  overrides: Partial<InputSource> = {},
): InputSource {
  return {
    name: 'test.md',
    stem: 'test',
    path: '/tmp/test.md',
    baseDir: '/tmp',
    markdown,
    ...overrides,
  };
}

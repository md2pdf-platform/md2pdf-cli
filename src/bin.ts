#!/usr/bin/env node

/**
 * md2pdf CLI entry point.
 *
 * Delegates to {@link ./cli}'s `main`, which returns the process exit code.
 * Unexpected exceptions are reported on stderr and mapped to exit code 3
 * (total failure) so scripts always see a contract-conformant status.
 */

import { main } from './cli';

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`md2pdf: internal error: ${message}\n`);
    process.exitCode = 3;
  });

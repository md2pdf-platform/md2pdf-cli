# tests/

End-to-end contract tests. Unlike the colocated `src/*.test.ts` unit
tests, these spawn the real CLI entry (`src/bin.ts` through `tsx`) as a
child process and assert the documented behavior of `docs/cli.md`:
exit codes, stdout/stderr stream separation, stdin handling, batch
semantics, output planning and `--report-json`.

## Contents

- `e2e.test.ts` — the suite. PDF-positive cases are gated on
  `resolveWeasyPrint()` succeeding in the test process, so they run on
  machines with WeasyPrint installed (or `MD2PDF_WEASYPRINT` set) and
  skip cleanly in CI.

## Conventions

- Every test uses fresh temp directories under the OS temp dir; nothing
  writes into the repository.
- Child processes always run with `cwd` = package root so `--import
  tsx` resolves; input/output paths are absolute.
- WeasyPrint availability is probed once at module load
  (`describe.skipIf` needs the value at collection time).

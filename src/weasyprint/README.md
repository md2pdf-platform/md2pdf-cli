# src/weasyprint/

Integration with the external WeasyPrint binary — the only runtime
dependency that is never bundled (it is a Python application with
system libraries; see `docs/install.md`).

## Contents

- `resolve.ts` — binary discovery. Resolution order:
  `--weasyprint-bin` > `MD2PDF_WEASYPRINT` > `weasyprint` on PATH >
  `python -m weasyprint` > `python3 -m weasyprint`. Each candidate is
  probed with `--version`; the result is cached for the process
  lifetime. `resetWeasyPrintCache()` is the test/doctor hook.
- `runner.ts` — `runWeasyPrint()`: spawns
  `weasyprint -u <base-url> <input.html> <output.pdf>` via execa with a
  configurable timeout and captured stderr; `isPdfFile()` validates the
  `%PDF-` magic; `cleanupTemp()` removes scratch files.
- `*.test.ts` — colocated unit tests (probe chain, failure paths, PDF
  magic validation).

## Dependencies

- Called by `src/render/pdf.ts` and probed up front by `src/run.ts`.
- `src/doctor.ts` reuses `resolveWeasyPrint()` for its environment
  check.
- `execa` is bundled into `dist/`; no Python or WeasyPrint files ship
  with the package.

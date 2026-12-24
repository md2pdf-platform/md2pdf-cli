# docs/

User-facing documentation for the md2pdf CLI.

## Contents

- `cli.md` — full command-line reference: options, input/output
  contract, exit codes, `--report-json` schema, examples.
- `install.md` — requirements and WeasyPrint installation options per
  platform, plus `md2pdf doctor` verification.

## Notes

- The behavioral contract (exit codes, stream separation, failure
  taxonomy) intentionally mirrors the reference Rust CLI documented in
  the platform megaplan; `cli.md` is the authoritative spec for
  scripts.

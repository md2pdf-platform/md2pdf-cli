# src/

CLI implementation in plain TypeScript. Everything here is bundled into
`dist/` by tsdown at build time; nothing in this directory is published
as source.

## Contents

- `bin.ts` — shebang entry point; delegates to `cli.ts` and maps
  unexpected exceptions to exit code 3.
- `cli.ts` — commander program definition: flags, subcommands
  (`completions`, `doctor`), argv-to-`CliConfig` mapping, exit-code
  plumbing.
- `config.ts` — `CliConfig` type, `--max-input-size` parsing
  (`parseSize`), `-t` to format-list mapping, worker-count policy.
- `inputs.ts` — positional argument resolution: stdin (`-`), files,
  globs (tinyglobby), UTF-8/BOM/size-cap enforcement, per-input
  failures.
- `outputs.ts` — `(input, format) -> target` planning: `-o` modes,
  stdout routing, collision/self-overwrite/existing-file policy, and
  atomic writes (temp file + rename).
- `convert.ts` — per-source orchestration: shared document computation,
  per-format rendering, stdout/file write dispatch, `SourceOutcome`.
- `run.ts` — top-level pipeline: resolve inputs, plan outputs, resolve
  WeasyPrint, bounded-parallel execution, diagnostics + summary +
  `--report-json`, contract exit codes (0/1/2/3/4).
- `diagnostics.ts` — stderr diagnostic formatting
  (`md2pdf: name:line:col: sev: msg [code]`), input-failure printing,
  JSON report builder.
- `completions.ts` — static completion scripts for bash, zsh, fish,
  powershell and elvish.
- `doctor.ts` — `md2pdf doctor` environment checks (Node, bundled
  assets, WeasyPrint resolution).
- `assets.ts` — runtime access to `assets/`: cached text reads,
  document/print CSS getters, KaTeX font `url()` -> `data:` URI
  embedding for the standalone bundle.
- `testkit.ts` — shared test fixtures (`testConfig`, `testSource`);
  imported only by `*.test.ts` files, never by production code.
- `render/` — markdown -> document -> HTML/PDF pipeline
  (see `render/README.md`).
- `weasyprint/` — external WeasyPrint binary discovery and process
  runner (see `weasyprint/README.md`).
- `*.test.ts` — colocated unit tests for the module of the same name.

## Dependencies

- `@overklassniy/md2pdf-core` supplies the markdown pipeline
  (`renderMarkdown`), standalone HTML wrapper, `@page` CSS builders and
  diagnostic types; bundled at build time.
- `commander` parses argv; `execa` spawns WeasyPrint; `tinyglobby`
  expands input globs. All are bundled — the published package has no
  runtime dependencies.
- `assets.ts` reads files under `assets/` relative to the module URL,
  which resolves to the package root from both `src/` (tsx dev) and the
  bundled `dist/` chunks.

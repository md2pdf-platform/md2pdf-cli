<p align="center">
  <img src="./assets/readme/hero.svg" width="100%" alt="md2pdf-cli — Markdown to deterministic PDF and standalone HTML, offline">
</p>

# md2pdf-cli

Turn Markdown into a deterministic PDF or a fully self-contained HTML
file, straight from the terminal — offline, with the same dialect and
rendering as the md2pdf web app.

## Install

```sh
npm install -g md2pdf-cli
```

PDF output additionally needs a WeasyPrint binary — see
[docs/install.md](docs/install.md) for per-platform instructions
(official Windows executables need no Python install).

## First run

```sh
# PDF beside the input
md2pdf report.md

# Standalone HTML — no WeasyPrint required
md2pdf -t html report.md

# Batch with globs and an output directory
md2pdf "docs/**/*.md" -t html -o out/

# Pipe through stdin/stdout
cat notes.md | md2pdf -o - > notes.pdf

# Check the environment
md2pdf doctor
```

## What you get

- **Same Markdown everywhere** — GFM, code highlighting, Mermaid
  diagrams, KaTeX math, front matter, alerts, footnotes and task
  lists, shared with the web app through `@overklassniy/md2pdf-core`.
- **Deterministic PDF** — bundled Inter and JetBrains Mono font pack
  and KaTeX fonts embedded as data URIs; identical output on every
  machine.
- **Batch-friendly** — glob inputs, bounded parallelism (`-j`), atomic
  writes and per-file failure isolation.
- **Script-safe streams** — stdout carries payload bytes only with
  `-o -`; diagnostics go to stderr, exit codes are stable (0–4), and
  `--report-json` emits a machine-readable run report.
- **Environment check** — `md2pdf doctor` verifies Node, bundled
  assets and the WeasyPrint probe chain.

## Documentation

- [docs/cli.md](docs/cli.md) — full CLI reference: options, input
  handling, output streams, exit codes, `--report-json` schema.
- [docs/install.md](docs/install.md) — requirements and WeasyPrint
  installation per platform.

## License

MIT

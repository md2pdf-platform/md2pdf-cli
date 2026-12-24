# md2pdf-cli

Offline Markdown-to-PDF and standalone-HTML command-line tool for the
md2pdf platform. Node.js >= 22.12, TypeScript, bundled with tsdown —
the published package has zero runtime dependencies.

Shares the Markdown dialect and document pipeline with `md2pdf-web`
through `@overklassniy/md2pdf-core`, so CLI output matches the web
app's rendering: GFM, code highlighting, Mermaid diagrams, KaTeX math,
front matter, and the full print stylesheet stack.

## Features

- **Two output formats** — `-t pdf` (via external WeasyPrint) and
  `-t html` (fully self-contained standalone document).
- **Batch-friendly** — glob inputs, bounded parallelism (`-j`), atomic
  writes, per-input failure isolation.
- **Script-safe streams** — stdout carries payload bytes only with
  `-o -`; all diagnostics and summaries go to stderr.
- **Stable exit codes** — 0 clean / 1 degraded / 2 partial / 3 total /
  4 usage, plus `--report-json` for machine-readable run reports.
- **Deterministic PDF** — bundled Inter + JetBrains Mono font pack and
  KaTeX fonts embedded as data URIs; identical output on every machine.
- **Environment check** — `md2pdf doctor` verifies Node, bundled
  assets and the WeasyPrint probe chain.

## Install

```sh
npm install -g md2pdf-cli
```

PDF output additionally needs a WeasyPrint binary — see
[docs/install.md](docs/install.md) for per-platform instructions
(official Windows executables need no Python install).

## Quick start

```sh
# PDF beside the input
md2pdf report.md

# Standalone HTML — no WeasyPrint required
md2pdf -t html report.md

# Batch with explicit output directory
md2pdf "docs/**/*.md" -t html -o out/

# stdin -> stdout piping
cat notes.md | md2pdf -o - > notes.pdf

# Check the environment
md2pdf doctor
```

## Documentation

- [docs/cli.md](docs/cli.md) — full CLI reference: options, input
  handling, output streams, exit codes, `--report-json` schema.
- [docs/install.md](docs/install.md) — requirements and WeasyPrint
  installation per platform.

## Development

```sh
pnpm install
pnpm assets:gen   # materialize assets/generated/ (also runs via hooks)
pnpm dev -- --help
pnpm test         # unit + e2e contract tests
pnpm build        # bundle to dist/
pnpm lint && pnpm typecheck
```

PDF e2e tests activate automatically when a WeasyPrint binary resolves
(set `MD2PDF_WEASYPRINT` to point at one explicitly).

## License

MIT

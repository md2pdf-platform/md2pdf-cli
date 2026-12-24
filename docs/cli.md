# CLI reference

`md2pdf` converts Markdown files to PDF or standalone HTML. It is a
Node.js >= 22.12 command-line tool distributed as a single bundled
package: the Markdown pipeline comes from `@overklassniy/md2pdf-core`,
PDF rendering is delegated to an external WeasyPrint binary, and
`-t html` output needs no external tools at all.

## Synopsis

```
md2pdf [OPTIONS] [INPUT]...
md2pdf completions <SHELL>
md2pdf doctor [--weasyprint-bin <PATH>]
```

`INPUT` accepts files, glob patterns (`docs/*.md`), `-`, or nothing
(which reads stdin). With no `-o`, a single input writes `<name>.pdf`
(or `.html`) beside the input; multiple inputs require `-o <dir>`.

## Options

| Option | Default | Description |
| ------ | ------- | ----------- |
| `-o, --output <PATH>` | beside input | Output file, directory (batch), or `-` for stdout |
| `-t, --to <pdf\|html\|both>` | `pdf` | Output format(s); `both` writes `.pdf` and `.html` per input |
| `--format <a4\|letter\|legal>` | `a4` | Paper size (PDF only) |
| `--orientation <portrait\|landscape>` | `portrait` | Page orientation (PDF only) |
| `--margin <none\|narrow\|normal\|wide>` | `normal` | Margin preset: 0 / 10 / 20 / 30 mm (PDF only) |
| `--header <TEXT>` | none | Running header, top-center on every page (PDF only) |
| `--page-numbers` / `--no-page-numbers` | on | `N / Total` numbering in the bottom margin (PDF only) |
| `--mermaid-fallback <error\|source>` | `error` | Failed mermaid diagrams: diagnostic or literal source block |
| `--math-fallback <error\|source>` | `error` | Failed math: diagnostic or literal LaTeX source |
| `--fetch-images` | off | Reserved: allow remote image fetching (currently a no-op; remote images stay URLs) |
| `--lang <CODE>` | front matter / `en` | Language override; document front matter `lang` wins |
| `--max-input-size <N>` | `64MiB` | Input byte cap; suffixes `K`/`M`/`G` allowed |
| `-j, --jobs <N>` | `min(cpus, 8)` | Batch parallelism |
| `--force` | off | Overwrite existing outputs (default: refuse collisions) |
| `-q, --quiet` | off | Suppress progress and summary output |
| `-v, --verbose` | off | Repeatable; shows info diagnostics and per-file timing |
| `--weasyprint-bin <PATH>` | auto | Explicit WeasyPrint binary path (PDF only) |
| `--timeout <SEC>` | `120` | WeasyPrint process timeout in seconds; `0` disables (PDF only) |
| `--report-json` | off | Append a JSON run report to stderr after the summary |
| `completions <bash\|zsh\|fish\|powershell\|elvish>` | — | Print a shell completion script to stdout |
| `doctor` | — | Check the installation: Node, bundled assets, WeasyPrint |

PDF-only flags are accepted but ignored for `-t html`; they never
change HTML output.

## WeasyPrint resolution

PDF output shells out to the `weasyprint` command. Resolution order:

1. `--weasyprint-bin <PATH>`;
2. `MD2PDF_WEASYPRINT` environment variable;
3. `weasyprint` on `PATH` (covers the official Windows executables);
4. `python -m weasyprint`, then `python3 -m weasyprint`.

Each candidate is probed with `--version`; the first that answers wins.
`md2pdf doctor` runs the same checks and reports the resolved version.
See `install.md` for installation options.

## Input handling

- UTF-8 text; a leading BOM is stripped. Invalid UTF-8 or oversized
  input (> `--max-input-size`) fails that input with a diagnostic.
- Globs expand relative to the working directory; a glob matching
  nothing is a usage error (exit 4).
- `-` (or no input) reads stdin once; it is labeled `<stdin>` in
  diagnostics. Combine with `-o -` to write the payload to stdout.
  `-t both` cannot write to stdout — pass `-o <directory>` instead.
- Self-overwrite (`md2pdf doc.md -o doc.md`) is refused unless
  `--force`; output collisions inside one run are always refused.

## Output streams

- **stdout carries payload bytes only** — the PDF/HTML when `-o -` is
  used. All diagnostics, progress, and summaries go to **stderr**.
  This makes `md2pdf doc.md -o - > out.pdf` and
  `md2pdf doc.md -o - 2>log.txt` script-safe.
- Writes are atomic: each output lands via a temp file + rename, so
  interrupted batches never leave truncated files.

## Exit codes

Stable contract — scripts may depend on it.

| Code | Meaning |
| ---- | ------- |
| 0 | Clean success, no degradations |
| 1 | Success with degradations (non-info diagnostics emitted, output written) |
| 2 | Partial batch failure (some inputs failed, others written) |
| 3 | Total failure (no output produced) |
| 4 | Usage or configuration error (bad flags, collisions, empty glob) |

A "degradation" is a non-info diagnostic: math/mermaid failure
fallbacks, unembeddable remote image, sanitized-away raw HTML, etc. Fatal
per-input errors (unreadable file, invalid UTF-8, oversize, render
failure, WeasyPrint launch failure) count as failures for that input.

`--report-json` appends a machine-readable document to stderr after the
summary:

```json
{
  "converted": 1,
  "failed": 0,
  "degraded": false,
  "exitCode": 0,
  "failures": [],
  "sources": [
    {
      "name": "report.md",
      "elapsedMs": 42,
      "diagnostics": [],
      "writes": [{ "target": "report.pdf", "ok": true }]
    }
  ]
}
```

## Examples

```sh
# Single file, PDF beside the input
md2pdf report.md

# Explicit output, A4 landscape with narrow margins
md2pdf report.md -o report.pdf --orientation landscape --margin narrow

# Batch: every markdown file under docs/ -> out/*.html, 8 parallel
md2pdf "docs/**/*.md" -t html -o out/ -j 8

# stdin -> stdout (pipe-friendly; diagnostics stay on stderr)
cat notes.md | md2pdf -o - > notes.pdf
md2pdf - < notes.md -o notes.html -t html

# Both formats for a directory of files
md2pdf slides/*.md -t both -o build/

# Verbose single run: per-file timing and info diagnostics
md2pdf -v big.md -o big.pdf

# JSON report for scripting
md2pdf --report-json docs/*.md -o out/ 2> report.json

# Environment check before scripting
md2pdf doctor
```

## Shell completions

```sh
md2pdf completions bash    # or zsh, fish, powershell, elvish
md2pdf completions zsh > "${fpath[1]}/_md2pdf"
```

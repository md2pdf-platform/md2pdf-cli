# src/render/

Markdown-to-output pipeline. Each input is rendered once into a shared
`DocumentComputation`, then each requested format produces bytes
independently — a failure in one format never affects the others.

## Contents

- `document.ts` — `computeDocument()`: runs core's `renderMarkdown`,
  upgrades `mermaid-render` diagnostics per `--mermaid-fallback`,
  synthesizes `math-render-failed` diagnostics from `.katex-error`
  spans per `--math-fallback`, and resolves document `lang`.
  `resolveLang()` implements the precedence front matter > `--lang` >
  `en`.
- `html.ts` — `renderHtml()`: standalone HTML via core's
  `buildStandaloneHtmlDocument` with document CSS + CLI base CSS; embeds
  KaTeX woff2 fonts as data URIs when the document contains math, with
  the KaTeX CDN stylesheet as last-resort fallback (mirrors the web
  app's `exportHtml()`).
- `pdf.ts` — `renderPdf()`: assembles the PDF stylesheet stack
  (document CSS, CLI base, WeasyPrint overrides, bundled font pack,
  `@page` rule from `buildWeasyPageCss`, KaTeX fonts), writes a temp
  HTML file, invokes WeasyPrint with `-u <input dir>` so relative image
  paths resolve against the source document, validates the `%PDF-`
  magic and reads the bytes back.
- `*.test.ts` — colocated unit tests.

## Dependencies

- Consumes `../inputs.ts` (`InputSource`), `../config.ts` (`CliConfig`,
  fallback modes), `../assets.ts` (CSS/font assets) and
  `../weasyprint/` (binary resolution + runner, PDF only).
- Core APIs used: `renderMarkdown`, `buildStandaloneHtmlDocument`,
  `buildWeasyPageCss`, `PageSettings`, `Diagnostic`.

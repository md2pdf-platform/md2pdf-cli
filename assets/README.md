# assets/

Static assets shipped inside the npm package (`files: ["dist",
"assets"]`). Everything the renderer needs at runtime lives here so the
published bundle stays self-contained.

## Contents

- `css/` — authored stylesheets (see `css/README.md`).
- `fonts/` — committed full-coverage woff binaries for the bundled
  font pack plus their OFL license texts (see `fonts/README.md`).
- `generated/` — gitignored output of `scripts/gen-assets.ts`:
  `document.css` (vendor + authored document CSS), `print-fonts.css`
  (`@font-face` rules with woff data URIs for Inter and JetBrains
  Mono), and `katex-fonts/` (KaTeX font binaries for `data:` URI
  embedding). Regenerate with `pnpm assets:gen`; `prebuild`,
  `predev`, `pretest` and `prepack` run it automatically.

## Dependencies

- `src/assets.ts` resolves every file under this directory relative to
  the module URL — the package root both from `src/` (tsx development)
  and from the bundled `dist/` chunks.
- `scripts/gen-assets.ts` writes `generated/` by reading vendor CSS
  out of `@overklassniy/md2pdf-core` and `katex`, plus the committed
  `assets/fonts/*.woff` binaries, at build time.

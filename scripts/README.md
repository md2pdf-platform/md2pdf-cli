# scripts/

Build-time tooling, run through `tsx` (never shipped in `dist/`).

## Contents

- `gen-assets.ts` — materializes `assets/generated/` (gitignored,
  packed via `prepack`):
  - `document.css` — core `getDocumentCss()` (vendor stylesheets
    resolved via `createRequire`) concatenated with
    `assets/css/cli-base.css`;
  - `print-fonts.css` — `@font-face` rules embedding the full-coverage
    woff binaries from `assets/fonts/` (Inter weights 400/500/600/700
    plus italics, JetBrains Mono 400/700 plus italics) as data URIs;
  - `katex-fonts/` — KaTeX font binaries (woff2 + ttf) copied flat so
    `src/assets.ts` can embed them as data URIs without a `katex`
    install at runtime.

  Wired into `prebuild`, `predev`, `pretest` and `prepack`; also
  runnable standalone as `pnpm assets:gen`.

## Dependencies

- Reads `@overklassniy/md2pdf-core` (`getDocumentCss`), `katex` font
  files and the committed `assets/fonts/*.woff` binaries — core and
  katex are devDependencies resolved at build time only.

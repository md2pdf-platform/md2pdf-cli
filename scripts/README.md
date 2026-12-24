# scripts/

Build-time tooling, run through `tsx` (never shipped in `dist/`).

## Contents

- `gen-assets.ts` — materializes `assets/generated/` (gitignored,
  packed via `prepack`):
  - `document.css` — core `getDocumentCss()` (vendor stylesheets
    resolved via `createRequire`) concatenated with
    `assets/css/cli-base.css`;
  - `print-fonts.css` — `@font-face` rules embedding Inter and
    JetBrains Mono woff2 subsets (latin, latin-ext, cyrillic,
    cyrillic-ext; weights 400/500/600/700 sans, 400/700 mono) as data
    URIs;
  - `katex-fonts/` — KaTeX font binaries (woff2 + ttf) copied flat so
    `src/assets.ts` can embed them as data URIs without a `katex`
    install at runtime.

  Wired into `prebuild`, `predev`, `pretest` and `prepack`; also
  runnable standalone as `pnpm assets:gen`.

## Dependencies

- Reads `@overklassniy/md2pdf-core` (`getDocumentCss`), `katex` font
  files and `@fontsource/*` packages — all devDependencies resolved at
  build time only.

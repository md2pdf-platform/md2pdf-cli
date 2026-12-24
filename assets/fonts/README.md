# assets/fonts/

Font binaries bundled into PDF output, committed to git. Committed
directly (not generated) because WeasyPrint selects a single
`@font-face` per family and weight: the `@fontsource` packages ship
only unicode-range subsets, which left digits, punctuation and Latin
glyphs uncovered in Cyrillic runs — they fell back to host fonts or
disappeared. Each file here is the merge of every subset for its
weight, giving one face full script coverage.

`scripts/gen-assets.ts` embeds these files into
`assets/generated/print-fonts.css` as `@font-face` data URIs (woff).

## Contents

- `inter-400.woff`, `inter-400-italic.woff`, `inter-500.woff`,
  `inter-600.woff`, `inter-700.woff`, `inter-700-italic.woff` —
  Inter, merged from the `@fontsource/inter` subsets.
- `jetbrains-mono-400.woff`, `jetbrains-mono-400-italic.woff`,
  `jetbrains-mono-700.woff` — JetBrains Mono, merged from the
  `@fontsource/jetbrains-mono` subsets.
- `OFL-Inter.txt` — SIL Open Font License 1.1 for Inter.
- `OFL-JetBrainsMono.txt` — SIL Open Font License 1.1 for JetBrains
  Mono.

## Rationale

Inter and JetBrains Mono cover Latin and Cyrillic, ship under the OFL,
and give deterministic PDF rendering identical on every machine —
WeasyPrint never falls back to host fonts for text or code.

## Regenerating

The merges were produced once with fontTools (`fontTools.merge.Merger`
over the `.woff` subset files in `node_modules/@fontsource/*/files/`,
saved back as `.woff`). Re-run only when intentionally changing the
font sources or weights; keep the file names in sync with
`PRINT_FONT_FACES` in `scripts/gen-assets.ts`.

# assets/fonts/

License texts for the font pack bundled into PDF output. The font
binaries themselves are materialized by `scripts/gen-assets.ts` into
`assets/generated/print-fonts.css` as `@font-face` data URIs (woff2)
from the `@fontsource/inter` and `@fontsource/jetbrains-mono` npm
packages — the npm tarballs carry these same license texts.

## Contents

- `OFL-Inter.txt` — SIL Open Font License 1.1 for Inter.
- `OFL-JetBrainsMono.txt` — SIL Open Font License 1.1 for JetBrains
  Mono.

## Rationale

Inter and JetBrains Mono cover Latin and Cyrillic, ship under the OFL,
and give deterministic PDF rendering identical on every machine —
WeasyPrint never falls back to host fonts for text or code.

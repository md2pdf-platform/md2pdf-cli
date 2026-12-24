# assets/css/

Authored stylesheets, committed to git and shipped verbatim.

## Contents

- `cli-base.css` — shared base rules appended after the document
  stylesheet for both HTML and PDF output: the `body` margin reset that
  mirrors the web app's normalize step, unordered-list marker ordering
  by nesting depth (`square` at level 2, `circle` deeper) matching the
  web preview, and flattened `padding-left` on nested lists so all
  levels share one left edge (marker shape carries the depth).
- `print-weasy.css` — WeasyPrint-only overrides appended last in the
  PDF stylesheet stack: neutralizes the `.markdown-body` column chrome
  (`max-width`, auto margins, padding) so content uses the full `@page`
  text area, pins `font-family` to the bundled Inter-first stack, keeps
  footnote links inside `sup`/`sub` clickable (WeasyPrint collapses
  their zero-height inline boxes into dead link annotations), and draws
  `.md2pdf-checkbox` task-list boxes that replace native checkbox
  inputs in the PDF HTML. Never included in HTML output.

## Dependencies

- Concatenated by `scripts/gen-assets.ts` into
  `assets/generated/document.css` (base only) and read directly by
  `src/assets.ts` (`getCliBaseCss`, `getPrintWeasyCss`).
- `document.css` (generated) already contains core's full print
  fragmention rules (`break-inside: avoid`, `@media print` `.no-print`
  handling); `print-weasy.css` must not duplicate them.

# Contributing to md2pdf-cli

Thanks for your interest in contributing. This document describes how to set
up the project, the conventions this repository follows, and how to get a
change merged.

## Prerequisites

- Node.js >= 22.12
- pnpm 12 via corepack (`corepack enable`, then `corepack pnpm --version`)
- WeasyPrint — optional, only needed for PDF output and the PDF e2e tests
  (see [docs/install.md](docs/install.md); set `MD2PDF_WEASYPRINT` to point
  at a binary explicitly)

## Setup

```bash
git clone https://github.com/md2pdf-platform/md2pdf-cli.git
cd md2pdf-cli
pnpm install
pnpm dev -- --help
```

`pnpm dev` runs the CLI from TypeScript sources via `tsx`; `pnpm build`
produces the self-contained `dist/` bundle.

## Development commands

| Command            | Purpose                                  |
| ------------------ | ---------------------------------------- |
| `pnpm dev`         | run the CLI from sources (`tsx`)         |
| `pnpm build`       | bundle to `dist/` (regenerates assets)   |
| `pnpm assets:gen`  | materialize `assets/generated/` only     |
| `pnpm test`        | run Vitest (unit + e2e contract tests)   |
| `pnpm lint`        | ESLint                                   |
| `pnpm typecheck`   | `tsc --noEmit`                           |
| `pnpm format`      | Prettier                                 |

PDF e2e tests activate automatically when a WeasyPrint binary resolves and
self-skip otherwise, so the suite is green without it installed.

## Before submitting a pull request

1. Run `pnpm lint`, `pnpm typecheck`, and `pnpm test`. All three must pass.
2. Run `pnpm format` to normalize formatting.
3. Add or update tests for behavior changes — colocate `*.test.ts` next to
   the module it covers; CLI-level contract changes belong in
   `tests/e2e.test.ts`.
4. Update the README and any affected directory `README.md` files when the
   change alters documented behavior or adds/removes files.

## Conventions

- **Language.** All code, comments, documentation, issues, and commit messages
  are in English.
- **Commits.** Commit messages follow
  [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/):
  `type(scope): description`, imperative mood, under 72 characters. Reference
  related issues with `Refs #N`, `Fixes #N`, or `Closes #N` footers.
- **Comments and docs.** JSDoc for TypeScript/JavaScript. Plain text only:
  no emojis, no decorative Unicode, no pseudographics.
- **Directory READMEs.** Every directory that holds source code or other
  project artifacts has a `README.md` describing its purpose and contents.
  When you create a directory or meaningfully change one, add or update its
  README in the same change.
- **Reuse first.** Before adding a new utility or module, search `src/` for
  an existing implementation and extend it instead of duplicating.
- **Shared dialect.** Markdown parsing, HTML generation and page CSS come
  from `@overklassniy/md2pdf-core` — fix dialect-level issues there, not
  here. CLI-local code covers argument parsing, input/output handling,
  the WeasyPrint integration and PDF-specific HTML/CSS adaptations.

## Assets pipeline

`assets/` ships inside the npm package. `assets/generated/` is gitignored
output of `scripts/gen-assets.ts`, which runs automatically via `prebuild`,
`predev`, `pretest` and `prepack` — edit the sources under `assets/css/`
and `assets/fonts/`, never the generated files.

- CSS changes need no rebuild; TypeScript changes need `pnpm build` (or
  `pnpm dev`) to take effect.
- The font pack under `assets/fonts/` is committed on purpose: WeasyPrint
  picks one `@font-face` per family and weight, so the `@fontsource`
  unicode-range subsets cannot be used. See `assets/fonts/README.md` for
  the regeneration procedure.

## CI and releases

A single GitHub Actions workflow lives in `.github/workflows/`:

- **ci** – on every push to `main` and every pull request: `pnpm lint`,
  `pnpm typecheck`, `pnpm test`, `pnpm build`, plus a `--version` smoke
  test on the bundle.

There is no release workflow. A release is a git tag:

```bash
git tag v1.2.3
git push origin v1.2.3
```

Keep `version` in `package.json` in sync with the tag.

## Reporting bugs and requesting features

Use the issue templates on GitHub. A good bug report includes the command
line used, the Markdown input that triggers the problem, your environment
(Node.js version, WeasyPrint install method) and stderr output.

## Security issues

Do not open a public issue for a vulnerability. See
[SECURITY.md](SECURITY.md) for the reporting process.

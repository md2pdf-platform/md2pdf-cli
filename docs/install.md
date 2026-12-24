# Installation

## Requirements

- **Node.js >= 22.12** — the CLI is bundled JavaScript; no build step
  or TypeScript toolchain is needed at runtime.
- **WeasyPrint** — required only for PDF output (`-t pdf`, the
  default). `-t html` works without it. WeasyPrint is an external
  Python application; md2pdf never bundles or installs it.

## Install md2pdf

```sh
npm install -g md2pdf-cli
# or run without installing:
npx md2pdf-cli --help
```

The package has zero runtime dependencies: the Markdown pipeline,
stylesheets and font binaries are bundled at publish time.

## Install WeasyPrint

md2pdf probes these locations, in order: `--weasyprint-bin <PATH>`,
`MD2PDF_WEASYPRINT`, `weasyprint` on `PATH`, `python -m weasyprint`,
`python3 -m weasyprint`.

### Windows (recommended: official executable)

The WeasyPrint project ships self-contained Windows builds on its
GitHub releases page (no Python or GTK install needed):

1. Download `weasyprint-windows-onedir.zip` (or
   `weasyprint-windows-onefile.zip`) from
   <https://github.com/Kozea/WeasyPrint/releases>.
2. Unzip it somewhere permanent, e.g. `C:\Tools\weasyprint\`.
3. Point md2pdf at the binary, either per invocation:

   ```sh
   md2pdf --weasyprint-bin "C:\Tools\weasyprint\weasyprint.exe" doc.md
   ```

   or once for the shell:

   ```sh
   # PowerShell
   $env:MD2PDF_WEASYPRINT = "C:\Tools\weasyprint\weasyprint.exe"
   # cmd
   set MD2PDF_WEASYPRINT=C:\Tools\weasyprint\weasyprint.exe
   ```

   Adding the onedir folder to `PATH` also works — the probe finds
   `weasyprint.exe`/`weasyprint` on `PATH` automatically.

### Linux / macOS / other Python environments

Install WeasyPrint with its system libraries (Pango, cairo,
gdk-pixbuf, fonts) — the upstream installation guide lists the exact
packages per distribution:

- Guide: <https://doc.courtbouillon.org/weasyprint/stable/first_steps.html>
- Typical: `pip install weasyprint` (or `pipx install weasyprint`) after
  installing the Pango stack (`apt install libpango-1.0-0
  libpangoft2-1.0-0` on Debian/Ubuntu, `brew install pango` on macOS).

Once `weasyprint` is on `PATH` (or `python -m weasyprint` works), no
extra configuration is needed.

## Verify the installation

```sh
md2pdf doctor
```

`doctor` checks the Node version, bundled asset integrity and the full
WeasyPrint probe chain, printing `ok`/`FAIL` per check. It exits 0
when WeasyPrint resolves and 1 otherwise — HTML-only users can ignore
the failure.

## Offline behavior

- Markdown parsing, HTML generation, styling and font embedding are
  fully offline.
- PDF rendering delegates to the local WeasyPrint process; no network
  access is required unless the document references remote resources
  (images, fonts). WeasyPrint fetches `http(s)` URLs at render time —
  there is currently no flag to disable that (`--fetch-images` is a
  reserved no-op).

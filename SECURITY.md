# Security Policy

## Scope

`md2pdf-cli` is a local, offline command-line tool: it reads Markdown files
(or stdin), renders them through `@overklassniy/md2pdf-core`, and writes
PDF (via an external WeasyPrint binary) or standalone HTML files. There is
no backend, no network listener, and no telemetry.

Security issues in scope for this project include, for example:

- path handling flaws in input globs, `-o` output resolution, stdin/stdout
  streaming, or atomic writes that could write outside the intended
  location;
- unsafe invocation of the external WeasyPrint binary (argument injection,
  untrusted binary resolution order);
- flaws in the generated standalone HTML that could execute script when
  the file is opened in a browser;
- integrity issues in the bundled assets (fonts, stylesheets) shipped in
  the npm package.

Bugs in upstream dependencies (md2pdf-core, WeasyPrint, mermaid, KaTeX)
are best reported to those projects directly; report them here as well if
the CLI integrates them in an unsafe way.

## Supported versions

| Version | Supported          |
| ------- | ------------------ |
| 0.1.x   | Yes                |
| < 0.1   | No                 |

Only the latest release on the default branch receives security fixes.

## Reporting a vulnerability

Do not open a public GitHub issue for a security vulnerability.

Report privately through
[GitHub Security Advisories](https://github.com/md2pdf-platform/md2pdf-cli/security/advisories/new)
for this repository.

Include:

- a description of the vulnerability and its impact;
- steps to reproduce, with a sample Markdown input and command line if
  relevant;
- your environment (OS, Node.js version, WeasyPrint version or install
  method);
- any suggested fix or mitigation, if you have one.

You can expect an initial response within a few days. If the report is
confirmed, a fix will be prepared and released before the issue is
disclosed publicly, and you will be credited in the advisory unless you
prefer to remain anonymous.

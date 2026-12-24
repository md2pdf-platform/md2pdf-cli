/**
 * `md2pdf doctor` — environment diagnostics.
 *
 * Reports the pieces an installation needs: Node version, platform,
 * bundled-asset presence, and the WeasyPrint binary resolution (the only
 * external runtime dependency). Exit code is 0 when WeasyPrint resolves
 * (PDF output is usable), 1 otherwise — HTML-only users can ignore it.
 */

import { access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { assetPath } from './assets';
import { resolveWeasyPrint, resetWeasyPrintCache } from './weasyprint/resolve';

interface Check {
  name: string;
  ok: boolean;
  detail: string;
}

async function fileReadable(path: string): Promise<boolean> {
  try {
    await access(path, constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * Runs all checks and prints the report to stdout.
 *
 * @param weasyprintBin optional `--weasyprint-bin`-style override.
 * @returns process exit code (0 healthy, 1 weasyprint missing).
 */
export async function doctor(weasyprintBin?: string): Promise<number> {
  resetWeasyPrintCache();
  const checks: Check[] = [];

  checks.push({
    name: 'node',
    ok: true,
    detail: `${process.version} on ${process.platform}/${process.arch}`,
  });

  const requiredAssets = [
    'generated/document.css',
    'generated/print-fonts.css',
    'generated/katex-fonts',
    'css/cli-base.css',
    'css/print-weasy.css',
  ];
  for (const rel of requiredAssets) {
    const ok = await fileReadable(assetPath(rel));
    checks.push({
      name: `asset:${rel}`,
      ok,
      detail: ok ? 'present' : 'missing — run `pnpm assets:gen` (dev) or reinstall the package',
    });
  }

  const weasy = await resolveWeasyPrint(weasyprintBin);
  checks.push({
    name: 'weasyprint',
    ok: weasy.ok,
    detail: weasy.ok
      ? `${weasy.command.display} — ${weasy.command.version ?? 'version unknown'}`
      : `not found (probed: ${weasy.attempts.join(', ')}); ` +
        'install it or set MD2PDF_WEASYPRINT / --weasyprint-bin (see docs/install.md)',
  });

  for (const check of checks) {
    const mark = check.ok ? 'ok  ' : 'FAIL';
    process.stdout.write(`${mark} ${check.name}: ${check.detail}\n`);
  }

  return weasy.ok ? 0 : 1;
}

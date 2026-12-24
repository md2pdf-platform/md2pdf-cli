/**
 * Commander-based CLI definition.
 *
 * Thin wrapper over {@link ./run}: parses argv into a validated
 * {@link CliConfig} and dispatches subcommands (`completions`, `doctor`).
 * Usage errors exit 4 per the CLI contract; `--help`/`--version` exit 0.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Command,
  InvalidArgumentError,
  Option,
} from 'commander';
import {
  DEFAULT_MAX_INPUT_SIZE,
  DEFAULT_TIMEOUT_MS,
  formatsFor,
  parseSize,
  type CliConfig,
} from './config';
import { completionScript, COMPLETION_SHELLS, type CompletionShell } from './completions';
import { doctor } from './doctor';
import { run, EXIT_USAGE } from './run';

const here = dirname(fileURLToPath(import.meta.url));

interface PackageJson {
  name?: string;
  version?: string;
}

function packageInfo(): PackageJson {
  try {
    return JSON.parse(
      readFileSync(join(here, '..', 'package.json'), 'utf8'),
    ) as PackageJson;
  } catch {
    return {};
  }
}

function parsePositiveInt(value: string, name: string): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 0) {
    throw new InvalidArgumentError(`${name} must be a non-negative integer`);
  }
  return n;
}

function parseTimeout(value: string): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    throw new InvalidArgumentError('--timeout must be a non-negative number of seconds');
  }
  return n;
}

function parseMaxSize(value: string): number {
  try {
    return parseSize(value);
  } catch (error) {
    throw new InvalidArgumentError(
      error instanceof Error ? error.message : String(error),
    );
  }
}

/**
 * Builds the commander program (exported for `--help` snapshot tests).
 */
export function buildProgram(): Command {
  const pkg = packageInfo();
  const program = new Command();

  program
    .name('md2pdf')
    .description(
      'Convert Markdown to PDF or standalone HTML. ' +
        'Reads stdin when no input is given; writes the payload ' +
        'to stdout only with \'-o -\'.',
    )
    .version(pkg.version ?? '0.0.0', '-V, --version')
    .argument('[inputs...]', 'Markdown files or glob patterns; \'-\' or none reads stdin')
    .addOption(
      new Option('-o, --output <PATH>', 'output file, directory, or \'-\' for stdout'),
    )
    .addOption(
      new Option('-t, --to <format>', 'output format(s)')
        .choices(['pdf', 'html', 'both'])
        .default('pdf'),
    )
    .addOption(
      new Option('--format <size>', 'paper size (PDF only)')
        .choices(['a4', 'letter', 'legal'])
        .default('a4'),
    )
    .addOption(
      new Option('--orientation <dir>', 'page orientation (PDF only)')
        .choices(['portrait', 'landscape'])
        .default('portrait'),
    )
    .addOption(
      new Option('--margin <preset>', 'margin preset: none/narrow/normal/wide = 0/10/20/30mm (PDF only)')
        .choices(['none', 'narrow', 'normal', 'wide'])
        .default('normal'),
    )
    .addOption(new Option('--header <TEXT>', 'running header, top-center on every page (PDF only)'))
    .addOption(new Option('--page-numbers', 'emit "N / Total" page numbers (PDF only, default: on)').default(true))
    .addOption(new Option('--no-page-numbers', 'disable page numbers'))
    .addOption(
      new Option('--mermaid-fallback <mode>', 'mermaid render failure mode')
        .choices(['error', 'source'])
        .default('error'),
    )
    .addOption(
      new Option('--math-fallback <mode>', 'math render failure mode')
        .choices(['error', 'source'])
        .default('error'),
    )
    .addOption(new Option('--fetch-images', 'allow remote image fetching (reserved, currently a no-op)'))
    .addOption(new Option('--lang <CODE>', 'language override; front matter `lang` wins'))
    .addOption(
      new Option('--max-input-size <N>', 'input byte cap; suffixes K/M/G allowed')
        .default(DEFAULT_MAX_INPUT_SIZE)
        .argParser(parseMaxSize),
    )
    .addOption(
      new Option('-j, --jobs <N>', 'batch parallelism (default: min(cpus, 8))')
        .argParser((v) => parsePositiveInt(v, '--jobs')),
    )
    .addOption(new Option('--force', 'overwrite existing outputs'))
    .addOption(
      new Option('-q, --quiet', 'suppress progress and summary output').conflicts('verbose'),
    )
    .addOption(
      new Option('-v, --verbose', 'increase verbosity (repeatable)')
        .default(0)
        .argParser((_v, prev: number) => prev + 1),
    )
    .addOption(new Option('--weasyprint-bin <PATH>', 'explicit WeasyPrint binary path'))
    .addOption(
      new Option('--timeout <SEC>', 'WeasyPrint timeout in seconds (0 disables)')
        .default(DEFAULT_TIMEOUT_MS / 1000)
        .argParser(parseTimeout),
    )
    .addOption(new Option('--report-json', 'emit a JSON report on stderr'))
    .exitOverride();

  program
    .command('completions')
    .description('print a shell completion script to stdout')
    .argument('<shell>', `one of: ${COMPLETION_SHELLS.join(', ')}`)
    .exitOverride()
    .action((shell: string) => {
      if (!COMPLETION_SHELLS.includes(shell as CompletionShell)) {
        throw new InvalidArgumentError(
          `unknown shell ${JSON.stringify(shell)}; expected one of: ${COMPLETION_SHELLS.join(', ')}`,
        );
      }
      process.stdout.write(completionScript(shell as CompletionShell));
    });

  const doctorCmd = program
    .command('doctor')
    .description('check the md2pdf installation and environment')
    .option('--weasyprint-bin <PATH>', 'explicit WeasyPrint binary path')
    .allowUnknownOption(false)
    .exitOverride();
  doctorCmd.action(
    async (opts: { weasyprintBin?: string }, command: Command) => {
      // Commander resolves `--weasyprint-bin` against the root program's
      // option set even after the subcommand name, so the value can land
      // on either command; accept both.
      const bin =
        opts.weasyprintBin ??
        (command.parent?.opts().weasyprintBin as string | undefined);
      const code = await doctor(bin);
      process.exitCode = code;
    },
  );

  return program;
}

/** Maps parsed commander options to the validated runtime config. */
function toConfig(opts: Record<string, unknown>, to: string): CliConfig {
  const formatMap = { a4: 'A4', letter: 'Letter', legal: 'Legal' } as const;
  const jobs = opts.jobs as number | undefined;
  if (jobs !== undefined && jobs < 1) {
    throw new InvalidArgumentError('--jobs must be at least 1');
  }
  return {
    output: opts.output as string | undefined,
    formats: formatsFor(to as 'pdf' | 'html' | 'both'),
    format: formatMap[opts.format as keyof typeof formatMap],
    orientation: opts.orientation as 'portrait' | 'landscape',
    margin: opts.margin as 'none' | 'narrow' | 'normal' | 'wide',
    header: opts.header as string | undefined,
    pageNumbers: opts.pageNumbers as boolean,
    mermaidFallback: opts.mermaidFallback as 'error' | 'source',
    mathFallback: opts.mathFallback as 'error' | 'source',
    fetchImages: opts.fetchImages as boolean,
    lang: opts.lang as string | undefined,
    maxInputSize: Number(opts.maxInputSize),
    jobs,
    force: opts.force as boolean,
    quiet: opts.quiet as boolean,
    verbose: (opts.verbose as number) ?? 0,
    weasyprintBin: opts.weasyprintBin as string | undefined,
    timeoutMs: Math.round(Number(opts.timeout) * 1000),
    reportJson: opts.reportJson as boolean,
  };
}

/**
 * CLI entry: parses argv, runs the pipeline or a subcommand, returns the
 * exit code. Never throws for expected failures.
 *
 * @param argv full argv including node and script path.
 * @returns process exit code.
 */
export async function main(argv: string[] = process.argv): Promise<number> {
  const program = buildProgram();
  program.action(async (inputs: string[], _opts: unknown, command: Command) => {
    const opts = command.opts();
    const config = toConfig(opts, opts.to as string);
    process.exitCode = await run(config, inputs);
  });

  try {
    await program.parseAsync(argv);
    const code = process.exitCode;
    return typeof code === 'number' ? code : 0;
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    if (code === 'commander.helpDisplayed' || code === 'commander.version') {
      return 0;
    }
    // Commander already wrote the error+help to stderr before throwing
    // when exitOverride is set? No — with exitOverride it throws first;
    // print the message ourselves to keep the contract (stderr + exit 4).
    const message = error instanceof Error ? error.message : String(error);
    if (message.length > 0) {
      process.stderr.write(`md2pdf: ${message}\n`);
    }
    return EXIT_USAGE;
  }
}

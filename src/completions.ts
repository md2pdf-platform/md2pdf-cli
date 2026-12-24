/**
 * Shell completion script templates.
 *
 * Static, hand-written completions for the five supported shells —
 * the same set the reference CLI exposed through clap_complete.
 * `md2pdf completions <shell>` prints the matching script to stdout.
 */

export const COMPLETION_SHELLS = [
  'bash',
  'zsh',
  'fish',
  'powershell',
  'elvish',
] as const;

export type CompletionShell = (typeof COMPLETION_SHELLS)[number];

const OPTIONS =
  '-o --output -t --to --format --orientation --margin --header ' +
  '--page-numbers --no-page-numbers --mermaid-fallback --math-fallback ' +
  '--fetch-images --lang --max-input-size -j --jobs --force -q --quiet ' +
  '-v --verbose --weasyprint-bin --timeout --report-json';

const BASH = `# md2pdf bash completion
_md2pdf() {
  local cur prev
  COMPREPLY=()
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"
  case "$prev" in
    completions)
      COMPREPLY=( $(compgen -W "bash zsh fish powershell elvish" -- "$cur") )
      return
      ;;
    -o|--output|--header|--lang|--max-input-size|--jobs|-j|--weasyprint-bin|--timeout)
      COMPREPLY=( $(compgen -f -- "$cur") )
      return
      ;;
    -t|--to)
      COMPREPLY=( $(compgen -W "pdf html both" -- "$cur") )
      return
      ;;
    --format)
      COMPREPLY=( $(compgen -W "a4 letter legal" -- "$cur") )
      return
      ;;
    --orientation)
      COMPREPLY=( $(compgen -W "portrait landscape" -- "$cur") )
      return
      ;;
    --margin)
      COMPREPLY=( $(compgen -W "none narrow normal wide" -- "$cur") )
      return
      ;;
    --mermaid-fallback|--math-fallback)
      COMPREPLY=( $(compgen -W "error source" -- "$cur") )
      return
      ;;
  esac
  if [[ $cur == -* ]]; then
    COMPREPLY=( $(compgen -W "${OPTIONS} --help --version" -- "$cur") )
  else
    COMPREPLY=( $(compgen -f -X '!*.png' -- "$cur") )
  fi
}
complete -F _md2pdf md2pdf
`;

const ZSH = `#compdef md2pdf
# md2pdf zsh completion

_md2pdf() {
  local -a opts
  opts=(
    '-o[output file or directory]: :_files'
    '-t[output format]: :(pdf html both)'
    '--format[paper size]: :(a4 letter legal)'
    '--orientation[page orientation]: :(portrait landscape)'
    '--margin[margin preset]: :(none narrow normal wide)'
    '--header[running header text]:text:'
    '--page-numbers[emit page numbers]'
    '--no-page-numbers[disable page numbers]'
    '--mermaid-fallback[mermaid failure mode]: :(error source)'
    '--math-fallback[math failure mode]: :(error source)'
    '--fetch-images[allow remote image fetching]'
    '--lang[language override]:code:'
    '--max-input-size[max input size]:size:'
    '-j[jobs]:count:'
    '--jobs[jobs]:count:'
    '--force[overwrite existing outputs]'
    '-q[quiet]'
    '--quiet[quiet]'
    '-v[increase verbosity]'
    '--verbose[increase verbosity]'
    '--weasyprint-bin[weasyprint binary path]:path:_files'
    '--timeout[weasyprint timeout seconds]:seconds:'
    '--report-json[emit JSON report]'
    '--help[show help]'
    '--version[show version]'
  )

  if (( CURRENT == 2 )); then
    _arguments '1:command:(completions doctor)' && return
  fi
  if (( CURRENT == 3 )) && [[ "$words[2]" == "completions" ]]; then
    _describe 'shell' 'bash zsh fish powershell elvish'
    return
  fi
  _arguments $opts '*:input:_files' && return
}

_md2pdf "$@"
`;

const FISH = `# md2pdf fish completion

function __fish_md2pdf_needs_command
    set -l cmd (commandline -opc)
    if test (count $cmd) -eq 1
        return 0
    end
    return 1
end

function __fish_md2pdf_using_command
    set -l cmd (commandline -opc)
    if test (count $cmd) -ge 2; and test "$cmd[2]" = $argv[1]
        return 0
    end
    return 1
end

complete -c md2pdf -n '__fish_md2pdf_needs_command' -a 'completions doctor' -d 'Command'
complete -c md2pdf -n '__fish_md2pdf_using_command completions' -a 'bash zsh fish powershell elvish' -d 'Shell'

complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l output -s o -r -d 'Output file, directory, or - for stdout' -F
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l to -s t -r -d 'Output format' -a 'pdf html both'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l format -r -d 'Paper size' -a 'a4 letter legal'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l orientation -r -d 'Page orientation' -a 'portrait landscape'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l margin -r -d 'Margin preset' -a 'none narrow normal wide'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l header -r -d 'Running header text'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l page-numbers -d 'Emit page numbers'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l no-page-numbers -d 'Disable page numbers'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l mermaid-fallback -r -d 'Mermaid failure mode' -a 'error source'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l math-fallback -r -d 'Math failure mode' -a 'error source'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l fetch-images -d 'Allow remote image fetching'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l lang -r -d 'Language override'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l max-input-size -r -d 'Max input size'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l jobs -s j -r -d 'Batch parallelism'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l force -d 'Overwrite existing outputs'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l quiet -s q -d 'Suppress progress output'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l verbose -s v -d 'Increase verbosity'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l weasyprint-bin -r -d 'WeasyPrint binary path' -F
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l timeout -r -d 'WeasyPrint timeout (seconds)'
complete -c md2pdf -n 'not __fish_seen_subcommand_from completions doctor' -l report-json -d 'Emit JSON report on stderr'
`;

const POWERSHELL = `# md2pdf powershell completion
Register-ArgumentCompleter -Native -CommandName md2pdf -ScriptBlock {
  param($wordToComplete, $commandAst, $cursorPosition)

  $commands = @('completions', 'doctor')
  $options = @(
    '-o', '--output', '-t', '--to', '--format', '--orientation',
    '--margin', '--header', '--page-numbers', '--no-page-numbers',
    '--mermaid-fallback', '--math-fallback', '--fetch-images', '--lang',
    '--max-input-size', '-j', '--jobs', '--force', '-q', '--quiet',
    '-v', '--verbose', '--weasyprint-bin', '--timeout', '--report-json',
    '--help', '--version'
  )
  $shells = @('bash', 'zsh', 'fish', 'powershell', 'elvish')

  $tokens = $commandAst.CommandElements | ForEach-Object { $_.Extent.Text }
  if ($tokens.Count -le 1) {
    $commands + $options | Where-Object { $_ -like "$wordToComplete*" }
    return
  }
  if ($tokens[1] -eq 'completions') {
    $shells | Where-Object { $_ -like "$wordToComplete*" }
    return
  }
  $options | Where-Object { $_ -like "$wordToComplete*" }
}
`;

const ELVISH = `# md2pdf elvish completion
use builtin
use str

set -l md2pdf_opts ${OPTIONS}

fn md2pdf[args] {
  set -l ctx $args[1..-1]
  set -l last $ctx[-1]
  if (eq $last completions) {
    put bash zsh fish powershell elvish
    return
  }
  if (eq $last -o --output -t --to --format --orientation --margin --header --lang --max-input-size -j --jobs --weasyprint-bin --timeout) {
    # file/value completion is left to the default completer
    return
  }
  if (eq $last -t --to) { put pdf html both; return }
  if (eq $last --format) { put a4 letter legal; return }
  if (eq $last --orientation) { put portrait landscape; return }
  if (eq $last --margin) { put none narrow normal wide; return }
  if (eq $last --mermaid-fallback --math-fallback) { put error source; return }
  put $@md2pdf_opts
}

set -gx md2pdf:completion [md2pdf]
`;

const SCRIPTS: Record<CompletionShell, string> = {
  bash: BASH,
  zsh: ZSH,
  fish: FISH,
  powershell: POWERSHELL,
  elvish: ELVISH,
};

/**
 * Returns the completion script for a shell.
 *
 * @param shell target shell name.
 * @returns script text for stdout.
 */
export function completionScript(shell: CompletionShell): string {
  return SCRIPTS[shell];
}

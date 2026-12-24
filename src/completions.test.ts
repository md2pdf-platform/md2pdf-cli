import { describe, expect, it } from 'vitest';
import { COMPLETION_SHELLS, completionScript } from './completions';

describe('completionScript', () => {
  it('supports the five contract shells', () => {
    expect([...COMPLETION_SHELLS].sort()).toEqual([
      'bash',
      'elvish',
      'fish',
      'powershell',
      'zsh',
    ]);
  });

  it.each([...COMPLETION_SHELLS])('produces a non-trivial %s script', (shell) => {
    const script = completionScript(shell);
    expect(script.length).toBeGreaterThan(100);
    expect(script).toContain('md2pdf');
  });

  it('mentions shell names inside the completions payload', () => {
    for (const shell of COMPLETION_SHELLS) {
      expect(completionScript(shell)).toContain('completions');
    }
  });
});

import { describe, expect, it } from 'vitest';
import { passwordProblem } from './afApi';

describe('passwordProblem', () => {
  it('accepts a password with a letter and a number that matches its confirmation', () => {
    expect(passwordProblem('Secure2026', 'Secure2026')).toBeNull();
  });
  it('explains what is wrong', () => {
    expect(passwordProblem('short1', 'short1')).toMatch(/at least 8/);
    expect(passwordProblem('lettersonly', 'lettersonly')).toMatch(/letter and one number/);
    expect(passwordProblem('Secure2026', 'Secure2027')).toMatch(/do not match/);
  });
});

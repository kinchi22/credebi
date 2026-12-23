import { describe, expect, it } from 'vitest';
import { takesFocusAfterRetry } from './focus-after-retry';

const holding = (...held: readonly string[]) => ({ contains: (target: string) => held.includes(target) });

describe('takesFocusAfterRetry', () => {
  it('takes focus when it has fallen to something that holds the target, as the page does', () => {
    expect(takesFocusAfterRetry(holding('Manage', 'row'), 'Manage')).toBe(true);
  });

  it('takes focus when nothing has it', () => {
    expect(takesFocusAfterRetry(null, 'Manage')).toBe(true);
  });

  it('leaves focus on a control the User moved to', () => {
    expect(takesFocusAfterRetry(holding('row'), 'Manage')).toBe(false);
  });
});

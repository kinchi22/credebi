import { describe, expect, it } from 'vitest';
import { createTrendChoice } from './trend-choice';

describe('createTrendChoice', () => {
  it('leaves a render the page has not shown before to say whether the panel is open', () => {
    const choice = createTrendChoice();

    choice.record('first', false);

    expect(choice.recall('second')).toBeUndefined();
  });

  it('answers a render shown again with the panel as last shown, whichever render showed it', () => {
    const choice = createTrendChoice();

    choice.record('first', true);
    choice.record('second', false);

    expect(choice.recall('first')).toBe(false);
    choice.record('second', true);
    expect(choice.recall('first')).toBe(true);
  });
});

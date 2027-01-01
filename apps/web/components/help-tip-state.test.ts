import { describe, expect, it } from 'vitest';
import {
  helpTipAfter,
  helpTipMaxWidth,
  helpTipShift,
  isHelpTipOpen,
  type HelpTipState,
} from './help-tip-state';

const STATES: readonly HelpTipState[] = ['closed', 'hovered', 'pinned'];

describe('helpTipAfter', () => {
  it('opens a closed Help tip on hover, and keeps an open one as it is', () => {
    expect(helpTipAfter('closed', 'enter')).toBe('hovered');
    expect(helpTipAfter('hovered', 'enter')).toBe('hovered');
    expect(helpTipAfter('pinned', 'enter')).toBe('pinned');
  });

  it('closes a Help tip opened by hover when the pointer leaves, and keeps one opened by a click', () => {
    expect(helpTipAfter('hovered', 'leave')).toBe('closed');
    expect(helpTipAfter('pinned', 'leave')).toBe('pinned');
    expect(helpTipAfter('closed', 'leave')).toBe('closed');
  });

  it('pins a Help tip on a click whether it was closed or opened by hover, and closes a pinned one', () => {
    expect(helpTipAfter('closed', 'toggle')).toBe('pinned');
    expect(helpTipAfter('hovered', 'toggle')).toBe('pinned');
    expect(helpTipAfter('pinned', 'toggle')).toBe('closed');
  });

  it('closes a Help tip on Escape or a click outside however it was opened', () => {
    for (const state of STATES) {
      expect(helpTipAfter(state, 'dismiss')).toBe('closed');
    }
  });
});

describe('isHelpTipOpen', () => {
  it('shows the explanation while hovered or pinned, never while closed', () => {
    expect(STATES.map(isHelpTipOpen)).toEqual([false, true, true]);
  });
});

describe('helpTipShift', () => {
  it('leaves a panel at the start of its row while the button ends within it and it ends 24px or more inside the screen', () => {
    expect(helpTipShift({ left: 40, width: 256 }, 100, 390)).toBe(0);
    expect(helpTipShift({ left: 40, width: 256 }, 296, 390)).toBe(0);
    expect(helpTipShift({ left: 110, width: 256 }, 200, 390)).toBe(0);
  });

  it('shifts a panel right until it ends where its button does, when the button ends past it', () => {
    expect(helpTipShift({ left: 40, width: 256 }, 297, 1280)).toBe(1);
    expect(helpTipShift({ left: 16, width: 256 }, 442, 1280)).toBe(170);
  });

  it('shifts a panel left by as much as it runs past the 24px gutter on the right', () => {
    expect(helpTipShift({ left: 111, width: 256 }, 200, 390)).toBe(-1);
    expect(helpTipShift({ left: 200, width: 256 }, 260, 390)).toBe(-90);
  });

  it('stops a panel at the 24px gutter when its button ends past the gutter', () => {
    expect(helpTipShift({ left: 40, width: 256 }, 380, 390)).toBe(70);
    expect(helpTipShift({ left: 110, width: 256 }, 380, 390)).toBe(0);
  });

  it('never shifts a panel past the 24px gutter on the left', () => {
    expect(helpTipShift({ left: 100, width: 330 }, 150, 360)).toBe(-76);
    expect(helpTipShift({ left: 24, width: 330 }, 60, 360)).toBe(0);
  });
});

describe('helpTipMaxWidth', () => {
  it('keeps a 24px gutter on each side of the screen', () => {
    expect(helpTipMaxWidth(390)).toBe(342);
    expect(helpTipMaxWidth(1280)).toBe(1232);
  });
});

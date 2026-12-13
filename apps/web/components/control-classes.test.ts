import { describe, expect, it } from 'vitest';
import { CONTROL, DANGER_BUTTON, DANGER_OUTLINE_BUTTON, TEXTAREA_CONTROL } from './control-classes';

describe('the textarea control', () => {
  it('has no fixed height, so its rows set it, and otherwise looks like a control', () => {
    const textarea = TEXTAREA_CONTROL.split(' ');
    expect(textarea).not.toContain('h-control');
    expect(textarea).not.toContain('h-auto');
    expect(CONTROL.split(' ')).toContain('h-control');
    expect(textarea).toEqual(expect.arrayContaining(['rounded-control', 'border', 'border-border-control', 'bg-surface', 'text-text']));
  });
});

describe('the danger buttons', () => {
  it('draws the outline button on the surface with a danger edge and danger text', () => {
    const classes = DANGER_OUTLINE_BUTTON.split(' ');
    expect(classes).toEqual(expect.arrayContaining(['bg-surface', 'border-danger', 'text-danger', 'font-semibold', 'h-control']));
    expect(classes).not.toContain('bg-danger');
  });

  it('keeps the confirming button filled with danger', () => {
    const classes = DANGER_BUTTON.split(' ');
    expect(classes).toEqual(expect.arrayContaining(['bg-danger', 'text-surface']));
    expect(classes).not.toContain('border-danger');
  });
});

import { describe, expect, it } from 'vitest';
import { heldForRender } from './account-trend-figures';

const FIGURES = { renderId: 'first', answer: { outcome: 'answered' } };

const FAILED = { renderId: 'first', answer: { outcome: 'unavailable' } };

describe('heldForRender', () => {
  it('keeps the figures while the panel is open', () => {
    expect(heldForRender(FIGURES, 'first', true)).toBe(FIGURES);
  });

  it('keeps the figures while the panel is collapsed, to show them when it is opened again', () => {
    expect(heldForRender(FIGURES, 'first', false)).toBe(FIGURES);
  });

  it('drops them once the page has been rendered again, as after an Entry changes', () => {
    expect(heldForRender(FIGURES, 'second', true)).toBeUndefined();
    expect(heldForRender(FIGURES, 'second', false)).toBeUndefined();
  });

  it('shows a failed read while the panel stays open', () => {
    expect(heldForRender(FAILED, 'first', true)).toBe(FAILED);
  });

  it('forgets a failed read once the panel is collapsed, so that opening it reads again', () => {
    expect(heldForRender(FAILED, 'first', false)).toBeUndefined();
  });

  it('has none before anything was read', () => {
    expect(heldForRender(undefined, 'first', true)).toBeUndefined();
  });
});

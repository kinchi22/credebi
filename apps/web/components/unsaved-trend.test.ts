import { describe, expect, it } from 'vitest';
import { heldForRender } from './unsaved-trend';

const RENDER = { account: 'food' };

const HELD = { criteria: RENDER, answer: 'figures' };

describe('heldForRender', () => {
  it('keeps the figures read for the page as it stands, while the panel wants them', () => {
    expect(heldForRender(HELD, true, RENDER)).toBe(HELD);
  });

  it('drops them once the panel no longer wants them, as when it is collapsed', () => {
    expect(heldForRender(HELD, false, RENDER)).toBeUndefined();
  });

  it('drops them once the page has been rendered again, as after an Entry changes', () => {
    expect(heldForRender(HELD, true, { account: 'food' })).toBeUndefined();
  });

  it('has none before anything was read', () => {
    expect(heldForRender(undefined, true, RENDER)).toBeUndefined();
  });
});

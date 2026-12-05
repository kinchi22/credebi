import { describe, expect, it } from 'vitest';
import { rememberTab, rememberedTab, type TabStore } from './remembered-tab';

const memory = (): TabStore & { readonly items: Map<string, string> } => {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
};

const blocked = (): TabStore => {
  throw new DOMException('denied', 'SecurityError');
};

describe('remembered tab', () => {
  it('opens on Month when nothing is remembered', () => {
    expect(rememberedTab('/entries', () => memory())).toBe('month');
  });

  it('returns the category last remembered for that screen only', () => {
    const store = memory();
    rememberTab('/entries', 'quarter', () => store);
    expect(rememberedTab('/entries', () => store)).toBe('quarter');
    expect(rememberedTab('/income-statement', () => store)).toBe('month');
  });

  it('stores only the category name', () => {
    const store = memory();
    rememberTab('/entries', 'relative', () => store);
    expect([...store.items.values()]).toEqual(['relative']);
  });

  it('opens on Month for an unknown value', () => {
    const store = memory();
    store.setItem('date-presets-tab:/entries', 'decade');
    expect(rememberedTab('/entries', () => store)).toBe('month');
  });

  it('neither reads nor writes with an error when storage is blocked', () => {
    expect(rememberedTab('/entries', blocked)).toBe('month');
    expect(() => {
      rememberTab('/entries', 'year', blocked);
    }).not.toThrow();
  });
});

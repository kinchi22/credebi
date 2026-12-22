import { describe, expect, it } from 'vitest';
import { anchorNameOf, anchoredBelow, setAnchor } from './anchor';

describe('anchorNameOf', () => {
  it('makes a dashed identifier from an id, dropping characters a name cannot hold', () => {
    expect(anchorNameOf(':r1a:')).toBe('--r1a');
    expect(anchorNameOf('a-b_C9')).toBe('--a-b_C9');
  });
});

describe('setAnchor', () => {
  it('names the element as an anchor', () => {
    const set = new Map<string, string>();
    setAnchor({ style: { setProperty: (name, value) => void set.set(name, String(value)) } }, '--x');
    expect(Object.fromEntries(set)).toEqual({ 'anchor-name': '--x' });
  });

  it('does nothing without an element', () => {
    expect(() => {
      setAnchor(null, '--x');
    }).not.toThrow();
  });
});

describe('anchoredBelow', () => {
  it('lines the left edge up with the anchor and sits under it', () => {
    expect(anchoredBelow('--x', 'left', 'flip-block')).toEqual({
      positionAnchor: '--x',
      top: 'anchor(bottom)',
      left: 'anchor(left)',
      positionVisibility: 'always',
      positionTryFallbacks: 'flip-block',
    });
  });

  it('lines the right edge up with the anchor and sits under it', () => {
    expect(anchoredBelow('--x', 'right', 'flip-inline')).toEqual({
      positionAnchor: '--x',
      top: 'anchor(bottom)',
      right: 'anchor(right)',
      positionVisibility: 'always',
      positionTryFallbacks: 'flip-inline',
    });
  });
});

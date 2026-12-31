import { describe, expect, it } from 'vitest';
import {
  anchorNameOf,
  anchoredAbove,
  anchoredAtViewportFoot,
  anchoredBelow,
  fitsUnderOrAbove,
  roomBesideAnchor,
  setAnchor,
} from './anchor';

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

describe('anchoredAbove', () => {
  it('sits over the anchor at its width, turns under it, and goes out of sight with it', () => {
    expect(anchoredAbove('--x')).toEqual({
      positionAnchor: '--x',
      bottom: 'anchor(top)',
      left: 'anchor(left)',
      width: 'anchor-size(width)',
      positionVisibility: 'anchors-visible',
      positionTryFallbacks: 'flip-block',
    });
  });
});

describe('roomBesideAnchor', () => {
  it('is the room above the anchor when that side has more, less a gap at each end', () => {
    expect(roomBesideAnchor({ top: 300, bottom: 336 }, 360)).toBe(288);
  });

  it('is the room below the anchor when that side has more, less a gap at each end', () => {
    expect(roomBesideAnchor({ top: 40, bottom: 76 }, 360)).toBe(272);
  });

  it('is never below nothing', () => {
    expect(roomBesideAnchor({ top: 4, bottom: 40 }, 44)).toBe(0);
  });
});

describe('fitsUnderOrAbove', () => {
  const fits = (top: number, height: number, viewportHeight: number): boolean =>
    fitsUnderOrAbove({ top, bottom: top + 36 }, height, viewportHeight);

  it('fits under while the gap and the height end at the foot of the viewport or above it', () => {
    expect(fits(100, 578, 720)).toBe(true);
    expect(fits(100, 579, 720)).toBe(false);
  });

  it('fits above while the height and the gap start at the top of the viewport or below it', () => {
    expect(fits(378, 372, 420)).toBe(true);
    expect(fits(377, 372, 420)).toBe(false);
  });
});

describe('anchoredAtViewportFoot', () => {
  it('keeps the edge of the anchor and stands against the foot of the viewport', () => {
    expect(anchoredAtViewportFoot('--x', 'left', 'flip-inline')).toEqual({
      positionAnchor: '--x',
      top: 'auto',
      bottom: 0,
      marginBlock: 0,
      left: 'anchor(left)',
      positionVisibility: 'always',
      positionTryFallbacks: 'flip-inline',
    });
  });
});

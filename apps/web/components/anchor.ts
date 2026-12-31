import { type CSSProperties } from 'react';

export type AnchorEdge = 'left' | 'right';

export const GAP_TO_ANCHOR = 6;

export const fitsUnderOrAbove = (
  anchor: { readonly top: number; readonly bottom: number },
  height: number,
  viewportHeight: number,
): boolean => anchor.bottom + GAP_TO_ANCHOR + height <= viewportHeight || anchor.top - GAP_TO_ANCHOR - height >= 0;

export const anchorNameOf = (id: string): string => `--${id.replaceAll(/[^a-zA-Z0-9_-]/g, '')}`;

export function setAnchor(element: { readonly style: Pick<CSSStyleDeclaration, 'setProperty'> } | null, name: string): void {
  element?.style.setProperty('anchor-name', name);
}

const anchoredAt = (name: string, edge: AnchorEdge, fallbacks: string): CSSProperties => ({
  positionAnchor: name,
  ...(edge === 'left' ? { left: 'anchor(left)' } : { right: 'anchor(right)' }),
  positionVisibility: 'always',
  positionTryFallbacks: fallbacks,
});

export function anchoredBelow(name: string, edge: AnchorEdge, fallbacks: string): CSSProperties {
  return { ...anchoredAt(name, edge, fallbacks), top: 'anchor(bottom)' };
}

export function anchoredAbove(name: string): CSSProperties {
  return {
    ...anchoredAt(name, 'left', 'flip-block'),
    bottom: 'anchor(top)',
    width: 'anchor-size(width)',
    positionVisibility: 'anchors-visible',
  };
}

export const roomBesideAnchor = (
  anchor: { readonly top: number; readonly bottom: number },
  viewportHeight: number,
): number => Math.max(0, Math.max(anchor.top, viewportHeight - anchor.bottom) - 2 * GAP_TO_ANCHOR);

export function anchoredAtViewportFoot(name: string, edge: AnchorEdge, fallbacks: string): CSSProperties {
  return { ...anchoredBelow(name, edge, fallbacks), top: 'auto', bottom: 0, marginBlock: 0 };
}

import { type CSSProperties } from 'react';

export type AnchorEdge = 'left' | 'right';

export const anchorNameOf = (id: string): string => `--${id.replaceAll(/[^a-zA-Z0-9_-]/g, '')}`;

export function setAnchor(element: { readonly style: Pick<CSSStyleDeclaration, 'setProperty'> } | null, name: string): void {
  element?.style.setProperty('anchor-name', name);
}

export function anchoredBelow(name: string, edge: AnchorEdge, fallbacks: string): CSSProperties {
  return {
    positionAnchor: name,
    top: 'anchor(bottom)',
    ...(edge === 'left' ? { left: 'anchor(left)' } : { right: 'anchor(right)' }),
    positionVisibility: 'always',
    positionTryFallbacks: fallbacks,
  };
}

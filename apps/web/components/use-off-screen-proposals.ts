import { useEffect, useState, type RefObject } from 'react';

const FULLY_VISIBLE = 0.99;

export type OffScreenProposals = { readonly count: number; readonly showFirst: () => void };

export function useOffScreenProposals(region: RefObject<HTMLElement | null>, proposals: number): OffScreenProposals {
  const [offScreen, setOffScreen] = useState<readonly Element[]>([]);

  useEffect(() => {
    const buttons = [...(region.current?.querySelectorAll('[data-post]') ?? [])];
    const hidden = new Set<Element>();
    const observer = new IntersectionObserver(
      (observed) => {
        for (const { target, intersectionRatio } of observed) {
          if (intersectionRatio >= FULLY_VISIBLE) hidden.delete(target);
          else hidden.add(target);
        }
        setOffScreen(buttons.filter((button) => hidden.has(button)));
      },
      { threshold: [0, FULLY_VISIBLE, 1] },
    );
    for (const button of buttons) observer.observe(button);
    return () => {
      observer.disconnect();
    };
  }, [region, proposals]);

  return {
    count: proposals === 0 ? 0 : offScreen.length,
    showFirst: () => {
      const card = offScreen[0]?.closest('article');
      card?.scrollIntoView({ block: 'start' });
      card?.focus({ preventScroll: true });
    },
  };
}

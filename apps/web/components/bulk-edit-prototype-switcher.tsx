'use client';

import { useSearchParams } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

export const VARIANTS = [
  { key: 'A', name: 'Rows, unchanged until opened' },
  { key: 'B', name: 'Form, all four always shown' },
] as const;

export type Variant = (typeof VARIANTS)[number]['key'];

export const OUTCOMES = [
  { key: 'checks', name: 'Next save: real checks' },
  { key: 'gone', name: 'Next save: first entry is gone' },
  { key: 'failed', name: 'Next save: fails' },
] as const;

export type SimulatedOutcome = (typeof OUTCOMES)[number]['key'];

export const useVariant = (): Variant => (useSearchParams().get('variant') === 'B' ? 'B' : 'A');

const flip = (current: Variant): void => {
  const url = new URL(window.location.href);
  url.searchParams.set('variant', current === 'A' ? 'B' : 'A');
  window.history.replaceState(null, '', url);
};

export type PrototypeSwitcherProps = {
  readonly current: Variant;
  readonly outcome: SimulatedOutcome;
  readonly onOutcome: (outcome: SimulatedOutcome) => void;
  readonly state: string;
  readonly inDialog: boolean;
  readonly listens: boolean;
};

export function PrototypeSwitcher({ current, outcome, onOutcome, state, inDialog, listens }: PrototypeSwitcherProps): ReactNode {
  useEffect(() => {
    if (!listens) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      const { target } = event;
      if (target instanceof Element && target.closest('input, textarea, select, [role="radiogroup"], [contenteditable]') !== null) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') flip(current);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [current, listens]);

  if (process.env.NODE_ENV === 'production') return null;
  const place = inDialog
    ? 'shrink-0'
    : 'fixed top-2 left-1/2 z-50 w-max max-w-[calc(100%-1rem)] -translate-x-1/2 rounded-panel shadow-lift';
  const arrow = 'px-2 py-1 text-body';
  return (
    <div data-prototype className={`flex flex-wrap items-center justify-center gap-x-2 bg-ground-dark-raised px-3 py-1 text-[12px] text-text-on-dark ${place}`}>
      <button type="button" aria-label="Previous variant" className={arrow} onClick={() => { flip(current); }}>
        ←
      </button>
      <span>
        PROTOTYPE {current} ({VARIANTS.find(({ key }) => key === current)?.name})
      </span>
      <button type="button" aria-label="Next variant" className={arrow} onClick={() => { flip(current); }}>
        →
      </button>
      <select
        aria-label="Prototype outcome of the next save"
        value={outcome}
        onChange={(event) => {
          onOutcome(OUTCOMES.find(({ key }) => key === event.target.value)?.key ?? 'checks');
        }}
        className="rounded-control bg-ground-dark px-1 py-0.5 text-[12px] text-text-on-dark"
      >
        {OUTCOMES.map(({ key, name }) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
      <span className="basis-full text-center opacity-80">{state}</span>
    </div>
  );
}

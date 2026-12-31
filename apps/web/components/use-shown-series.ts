'use client';

import { useState } from 'react';
import { toggledSeries } from './chart-series';
import { domainOf, fittedTicks } from './chart-axis';
import { useFollowedValue } from './use-followed-value';

export type KeepShownSeries = (shownSeriesIds: readonly string[]) => Promise<void>;

export type ShownSeries = {
  readonly shown: readonly string[];
  readonly keep: KeepShownSeries;
};

export type ShownSeriesChart<Key extends string> = {
  readonly shown: readonly Key[];
  readonly ticks: readonly number[];
  readonly domain: [number, number];
  readonly toggle: (key: Key) => void;
};

const UNIT_TICKS: readonly number[] = [0, 1];

export function useShownSeries<Key extends string>(
  series: readonly { readonly key: Key; readonly id: string }[],
  given: ShownSeries,
  points: readonly Readonly<Record<Key, number>>[],
): ShownSeriesChart<Key> {
  const givenKeys = series.filter(({ id }) => given.shown.includes(id)).map(({ key }) => key);
  const [shown, setShown] = useState<readonly Key[]>(givenKeys);
  const [kept, setKept] = useState<readonly number[]>(UNIT_TICKS);
  const ticks = shown.length === 0 ? kept : fittedTicks(points.flatMap((point) => shown.map((key) => point[key])));
  const show = (next: readonly Key[]): void => {
    if (next.length === 0) {
      setKept(ticks);
    }
    setShown(next);
  };
  const awaitSave = useFollowedValue(givenKeys.join(), () => {
    show(givenKeys);
  });
  const toggle = (key: Key): void => {
    const next = toggledSeries(
      series.map((one) => one.key),
      shown,
      key,
    );
    show(next);
    awaitSave(given.keep(series.filter((one) => next.includes(one.key)).map(({ id }) => id)));
  };
  return { shown, ticks, domain: domainOf(ticks), toggle };
}

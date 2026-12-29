'use client';

import { type ReactNode } from 'react';
import {
  figureWidth,
  MARK_WIDTH,
  placeFigure,
  placeUnmeasured,
  type Bar,
  type BarKind,
  type FigurePlace,
} from './budget-bar';
import { BAR_FILL, BAR_THICKNESS, type BarThickness } from './budget-bar-classes';
import { useBarWidth } from './use-bar-width';

const BAR = 'relative';

const percent = (share: number): string => `${String(share * 100)}%`;

function BarParts({ bar, kind }: { readonly bar: Bar; readonly kind: BarKind }): ReactNode {
  return (
    <>
      <div data-testid="budget-bar-track" className={`absolute inset-y-0 left-0 ${BAR_FILL[kind].track}`} style={{ width: percent(bar.budget) }} />
      {bar.within > 0 ? (
        <div
          data-testid="budget-bar-actual"
          className={`absolute inset-y-0 left-0 ${BAR_FILL[kind].within}`}
          style={{ width: percent(bar.within) }}
        />
      ) : null}
      {bar.over > 0 ? (
        <div
          data-testid="budget-bar-over"
          className={`absolute inset-y-0 ${BAR_FILL[kind].over}`}
          style={{ left: percent(bar.budget), width: percent(bar.over) }}
        />
      ) : null}
    </>
  );
}

export type OnBarProps = {
  readonly end: number;
  readonly thickness: BarThickness;
  readonly children: ReactNode;
};

export function OnBar({ end, thickness, children }: OnBarProps): ReactNode {
  return (
    <span
      aria-hidden="true"
      className={`absolute inset-0 ${BAR_THICKNESS[thickness].line} text-surface`}
      style={{ clipPath: `inset(0 ${percent(1 - end)} 0 0)` }}
    >
      {children}
    </span>
  );
}

type BarProps = {
  readonly kind: BarKind;
  readonly bar: Bar | undefined;
  readonly text: string;
  readonly thickness: BarThickness;
};

type PlacedFigureProps = {
  readonly place: FigurePlace;
  readonly bar: Bar | undefined;
  readonly text: string;
  readonly shown: string;
  readonly thickness: BarThickness;
};

function PlacedFigure({ place, bar, text, shown, thickness }: PlacedFigureProps): ReactNode {
  const anchor = { start: 0, end: bar?.end ?? 0, mark: bar?.budget ?? 0 }[place.from];
  const wanted = `calc(${percent(anchor)} + ${String(place.offset)}px)`;
  const left = `max(0px, min(${wanted}, calc(100% - ${String(figureWidth(text))}px)))`;
  const label = (
    <span className={`absolute top-0 ${shown}`} style={{ left }}>
      {text}
    </span>
  );

  return (
    <>
      {label}
      {bar === undefined ? null : <OnBar end={bar.end} thickness={thickness}>{label}</OnBar>}
    </>
  );
}

export function WideBar({ kind, bar, text, thickness }: BarProps): ReactNode {
  const { box, width } = useBarWidth();
  const figure = figureWidth(text);
  const shares = { figure, end: bar?.end ?? 0, mark: bar?.budget ?? 0 };
  const measured = (): FigurePlace =>
    placeFigure({ width, figure, end: shares.end * width, mark: bar === undefined ? undefined : bar.budget * width });
  const places =
    width > 0
      ? [{ place: measured(), shown: '' }]
      : [
          { place: placeUnmeasured(shares, 'narrow'), shown: '@[20rem]:hidden' },
          { place: placeUnmeasured(shares, 'wide'), shown: 'hidden @[20rem]:block' },
        ];

  return (
    <div
      ref={box}
      data-testid={bar === undefined ? undefined : 'budget-bar'}
      className={`${BAR} ${BAR_THICKNESS[thickness].height} ${BAR_THICKNESS[thickness].line} @container max-wide:hidden`}
      style={{ minWidth: figure }}
    >
      {bar === undefined ? null : <BarParts bar={bar} kind={kind} />}
      {places.map(({ place, shown }) => (
        <PlacedFigure key={shown} place={place} shown={shown} bar={bar} text={text} thickness={thickness} />
      ))}
      {bar === undefined ? null : (
        <div
          data-testid="budget-bar-mark"
          className="absolute -inset-y-0.5 -translate-x-1/2 bg-bar-mark"
          style={{ left: percent(bar.budget), width: MARK_WIDTH }}
        />
      )}
    </div>
  );
}

export function PhoneBar({ kind, bar, text, thickness }: BarProps): ReactNode {
  return (
    <div data-testid={bar === undefined ? undefined : 'budget-bar'} className={`${BAR} ${BAR_THICKNESS[thickness].height} wide:hidden`}>
      {bar === undefined ? null : <BarParts bar={bar} kind={kind} />}
      <span className={`absolute top-0 left-2 ${BAR_THICKNESS[thickness].line}`}>{text}</span>
      {bar === undefined ? null : (
        <OnBar end={bar.end} thickness={thickness}>
          <span className="absolute top-0 left-2">{text}</span>
        </OnBar>
      )}
    </div>
  );
}

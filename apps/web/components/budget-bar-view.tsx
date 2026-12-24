'use client';

import { type ReactNode } from 'react';
import { figureWidth, holdsClearOfAnyMark, MARK_WIDTH, placeFigure, type Bar, type BarKind } from './budget-bar';
import { BAR_FILL } from './budget-bar-classes';
import { useBarWidth } from './use-bar-width';

const BAR = 'relative h-6';

const percent = (share: number): string => `${String(share * 100)}%`;

function BarParts({ bar, kind }: { readonly bar: Bar; readonly kind: BarKind }): ReactNode {
  return (
    <>
      <div data-testid="budget-bar-track" className="absolute inset-y-0 left-0 bg-bar-track" style={{ width: percent(bar.budget) }} />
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
  readonly children: ReactNode;
};

export function OnBar({ end, children }: OnBarProps): ReactNode {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 leading-6 text-surface"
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
};

type Column = { readonly width: number; readonly shown: string };

const beforeMeasuring = (figure: number): readonly Column[] => [
  { width: Math.max(96, holdsClearOfAnyMark(figure)), shown: '@[20rem]:hidden' },
  { width: 320, shown: 'hidden @[20rem]:block' },
];

type PlacedFigureProps = {
  readonly column: Column;
  readonly bar: Bar | undefined;
  readonly text: string;
};

function PlacedFigure({ column: { width, shown }, bar, text }: PlacedFigureProps): ReactNode {
  const figure = figureWidth(text);
  const end = bar?.end ?? 0;
  const place = placeFigure({
    width,
    figure,
    end: end * width,
    mark: bar === undefined ? undefined : bar.budget * width,
  });
  const anchor = { start: 0, end, mark: bar?.budget ?? 0 }[place.from];
  const wanted = `calc(${percent(anchor)} + ${String(place.offset)}px)`;
  const left = `max(0px, min(${wanted}, calc(100% - ${String(figure)}px)))`;
  const label = (
    <span className={`absolute top-0 ${shown}`} style={{ left }}>
      {text}
    </span>
  );

  return (
    <>
      {label}
      {bar === undefined ? null : <OnBar end={bar.end}>{label}</OnBar>}
    </>
  );
}

export function WideBar({ kind, bar, text }: BarProps): ReactNode {
  const { box, width } = useBarWidth();
  const figure = figureWidth(text);
  const columns = width > 0 ? [{ width, shown: '' }] : beforeMeasuring(figure);

  return (
    <div
      ref={box}
      data-testid={bar === undefined ? undefined : 'budget-bar'}
      className={`${BAR} @container leading-6 max-wide:hidden`}
      style={{ minWidth: figure }}
    >
      {bar === undefined ? null : <BarParts bar={bar} kind={kind} />}
      {columns.map((column) => (
        <PlacedFigure key={column.shown} column={column} bar={bar} text={text} />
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

export function PhoneBar({ kind, bar, text }: BarProps): ReactNode {
  return (
    <div data-testid={bar === undefined ? undefined : 'budget-bar'} className={`${BAR} wide:hidden`}>
      {bar === undefined ? null : <BarParts bar={bar} kind={kind} />}
      <span className="absolute top-0 left-2 leading-6">{text}</span>
      {bar === undefined ? null : (
        <OnBar end={bar.end}>
          <span className="absolute top-0 left-2">{text}</span>
        </OnBar>
      )}
    </div>
  );
}

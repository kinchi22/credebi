'use client';

import { type ReactNode } from 'react';
import { placeFigure, type Bar, type BarKind } from './budget-bar';
import { BAR_FILL } from './budget-bar-classes';
import { useBarRoom } from './use-bar-room';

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
      className="absolute inset-0 leading-6 text-surface wide:hidden"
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

export function WideBar({ kind, bar, text }: BarProps): ReactNode {
  const { box, label, width, figure } = useBarRoom(text);
  const place =
    width > 0 && figure > 0
      ? placeFigure({
          width,
          figure,
          end: (bar?.end ?? 0) * width,
          mark: bar === undefined ? undefined : bar.budget * width,
        })
      : undefined;

  return (
    <div ref={box} data-testid={bar === undefined ? undefined : 'budget-bar'} className={`${BAR} max-wide:hidden`}>
      {bar === undefined ? null : (
        <>
          <BarParts bar={bar} kind={kind} />
          <div
            data-testid="budget-bar-mark"
            className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 bg-bar-mark"
            style={{ left: percent(bar.budget) }}
          />
        </>
      )}
      <span
        ref={label}
        className={`absolute top-0 leading-6 ${place === undefined ? 'invisible' : ''} ${place?.inside === true ? 'text-surface' : 'text-text'}`}
        style={{ left: place?.left ?? 0 }}
      >
        {text}
      </span>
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

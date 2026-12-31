import { type ReactNode } from 'react';
import { typeClasses } from './type-classes';

export type ChartSeriesLook = {
  readonly color: string;
  readonly dash?: string;
  readonly emphasised?: boolean;
  readonly bar?: boolean;
};

const DOT_OUTLINE = 'var(--color-surface)';

const HIDDEN_SWATCH = 'var(--color-border-control)';

const SOLID = '0';

export const CHART_LOOK = { margin: { top: 12, right: 16, bottom: 0, left: 0 } } as const;

const AXIS_LOOK = {
  tick: { fill: 'var(--color-text-muted)', className: 'text-label font-sans' },
  tickLine: false,
  axisLine: false,
} as const;

export const X_AXIS_LOOK = { ...AXIS_LOOK, minTickGap: 24 } as const;

export const Y_AXIS_LOOK = { ...AXIS_LOOK, width: 56 } as const;

export const GRID_LOOK = { vertical: false, stroke: 'var(--color-border)' } as const;

export const ZERO_LINE_LOOK = { y: 0, stroke: 'var(--color-text-muted)', strokeDasharray: '2 3' } as const;

export const TOOLTIP_LOOK = { cursor: { stroke: 'var(--color-border-control)' }, isAnimationActive: false } as const;

const strokeWidthOf = ({ emphasised = false }: ChartSeriesLook): number => (emphasised ? 3 : 2);

const dotLook = ({ color }: ChartSeriesLook) =>
  ({ r: 3, fill: color, stroke: color, strokeWidth: 0, strokeDasharray: SOLID }) as const;

type DotPosition = {
  readonly cx?: number | undefined;
  readonly cy?: number | undefined;
  readonly index?: number | undefined;
};

const activeDotLook =
  ({ color }: ChartSeriesLook) =>
  ({ cx, cy, index }: DotPosition): ReactNode =>
    cx === undefined || cy === undefined ? null : (
      <circle
        key={`active-${String(index)}`}
        className="chart-active-dot"
        cx={cx}
        cy={cy}
        r={6.5}
        fill={color}
        stroke={DOT_OUTLINE}
        strokeWidth={3}
      />
    );

export const lineLook = (look: ChartSeriesLook) =>
  ({
    type: 'monotone',
    stroke: look.color,
    strokeWidth: strokeWidthOf(look),
    strokeDasharray: look.dash ?? SOLID,
    dot: dotLook(look),
    activeDot: activeDotLook(look),
    isAnimationActive: false,
  }) as const;

function SeriesSwatch({ color, dash, bar = false }: ChartSeriesLook): ReactNode {
  if (bar) {
    return (
      <svg width={18} height={10} aria-hidden="true" className="shrink-0">
        <rect x={4} width={10} height={10} fill={color} />
      </svg>
    );
  }
  return (
    <svg width={18} height={6} aria-hidden="true" className="shrink-0">
      <line x1={0} y1={3} x2={18} y2={3} stroke={color} strokeWidth={2.5} strokeDasharray={dash} />
    </svg>
  );
}

export type ChartTooltipRow = {
  readonly key: string;
  readonly label: string;
  readonly look: ChartSeriesLook;
  readonly value: string;
  readonly negative: boolean;
};

export type ChartTooltipCardProps = {
  readonly title: string;
  readonly rows: readonly ChartTooltipRow[];
};

export function ChartTooltipCard({ title, rows }: ChartTooltipCardProps): ReactNode {
  return (
    <div role="tooltip" className="min-w-56 rounded-card border border-border bg-surface px-4 py-3 shadow-lift">
      <div className={`mb-2 text-text-muted ${typeClasses.date}`}>{title}</div>
      {rows.map(({ key, label, look, value, negative }) => (
        <div key={key} className="flex items-center justify-between gap-6 py-0.5">
          <span className={`flex items-center gap-2 text-text ${typeClasses['body-dense']}`}>
            <SeriesSwatch {...look} />
            {label}
          </span>
          <span
            className={`${typeClasses.figure} ${look.emphasised === true ? 'font-medium' : ''} ${
              negative ? 'text-danger' : 'text-text'
            }`}
          >
            {value}
          </span>
        </div>
      ))}
    </div>
  );
}

const LEGEND = 'mt-2 flex flex-wrap justify-center gap-x-5 gap-y-1';

const LEGEND_ITEM = `flex items-center gap-2 py-1 ${typeClasses['body-dense']}`;

export type ChartKeyProps = {
  readonly items: readonly { readonly key: string; readonly label: string; readonly look: ChartSeriesLook }[];
};

export function ChartKey({ items }: ChartKeyProps): ReactNode {
  return (
    <ul className={LEGEND}>
      {items.map(({ key, label, look }) => (
        <li key={key} className={`${LEGEND_ITEM} text-text`}>
          <SeriesSwatch {...look} />
          {label}
        </li>
      ))}
    </ul>
  );
}

export type ChartLegendItem<Key extends string> = {
  readonly key: Key;
  readonly label: string;
  readonly look: ChartSeriesLook;
  readonly shown: boolean;
};

export type ChartLegendProps<Key extends string> = {
  readonly label: string;
  readonly items: readonly ChartLegendItem<Key>[];
  readonly onToggle: (key: Key) => void;
};

export function ChartLegend<Key extends string>({ label, items, onToggle }: ChartLegendProps<Key>): ReactNode {
  return (
    <div role="group" aria-label={label} className={LEGEND}>
      {items.map(({ key, label: itemLabel, look, shown }) => (
        <button
          key={key}
          type="button"
          aria-pressed={shown}
          onClick={() => {
            onToggle(key);
          }}
          className={`${LEGEND_ITEM} ${shown ? 'text-text' : 'text-text-muted opacity-50'}`}
        >
          <SeriesSwatch {...look} color={shown ? look.color : HIDDEN_SWATCH} />
          {itemLabel}
        </button>
      ))}
    </div>
  );
}

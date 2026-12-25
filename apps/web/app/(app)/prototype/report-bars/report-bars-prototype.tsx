'use client';

import { type Money } from '@repo/contracts';
import { shareOfTotal } from '@repo/core/entries';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { formatAmount } from '../../../../components/amount';
import { figureWidth, leftOf, placeFigure } from '../../../../components/budget-bar';
import { LeaveGuardProvider } from '../../../../components/leave-guard';
import { formatShare } from '../../../../components/share';
import { Sidebar } from '../../../../components/sidebar';
import { GroupToggle } from '../../../../components/statement-group';
import { PLACEMENT, STATEMENT_COLUMNS } from '../../../../components/statement-tables';
import { PAGE_HEADING } from '../../../../components/text-classes';
import { Band } from '../../../../components/type-band';
import { useBarWidth } from '../../../../components/use-bar-width';
import { REPORTS, type Kind, type Report, type Section } from './fixtures';

const VARIANTS = { A: 'Amount on the bar', B: 'Bar column', C: 'Thin bar under the row' } as const;
type Variant = keyof typeof VARIANTS;

const FILL: Readonly<Record<Kind, string>> = {
  expense: 'bg-bar-expense',
  revenue: 'bg-bar-revenue',
  asset: 'bg-type-asset',
  liability: 'bg-type-liability',
  net: 'bg-bar-net',
};

const GRID: Readonly<Record<Variant, string>> = {
  A: 'grid-cols-[minmax(0,1fr)_auto] wide:grid-cols-[minmax(0,min(150px,30%))_1fr_auto]',
  B: 'grid-cols-[minmax(0,1fr)_auto_auto] wide:grid-cols-[minmax(0,min(150px,30%))_1fr_auto_auto]',
  C: 'grid-cols-[minmax(0,1fr)_auto_auto]',
};
const ROW = 'col-span-full grid grid-cols-subgrid items-center border-b border-border last:border-b-0';
const TOTAL = 'col-span-full flex justify-between gap-3 border-t-2 border-border py-2 font-semibold';
const AMOUNT = `text-right whitespace-nowrap ${typeClasses.figure}`;
const SHARE = `text-right whitespace-nowrap text-text-muted ${typeClasses['figure-sm']}`;

type Line = {
  readonly label: ReactNode;
  readonly amount: number;
  readonly share?: string;
  readonly kind: Kind;
  readonly scale: number;
  readonly style: 'account' | 'group' | 'grouped';
};

const lengthOf = ({ amount, scale }: Line): number => (scale === 0 ? 0 : Math.max(0, amount) / scale);
const percent = (share: number): string => `${String(share * 100)}%`;
const nameClass = ({ style }: Line): string =>
  `text-left wrap-anywhere ${style === 'group' ? 'font-semibold' : 'py-2'} ${style === 'grouped' ? 'pl-4' : ''}`;
const weight = ({ style }: Line): string => (style === 'group' ? 'font-medium' : '');

function Fill({ line, className }: { readonly line: Line; readonly className: string }): ReactNode {
  return lengthOf(line) > 0 ? <div className={`${FILL[line.kind]} ${className}`} style={{ width: percent(lengthOf(line)) }} /> : null;
}

function VariantA({ line }: { readonly line: Line }): ReactNode {
  const { box, width } = useBarWidth();
  const text = formatAmount(line.amount as Money);
  const end = lengthOf(line);
  const place = placeFigure({ width, figure: figureWidth(text), end: end * width, mark: undefined });
  const label = (
    <span className="absolute top-0 whitespace-nowrap" style={{ left: leftOf(place, end * width, undefined) }}>
      {text}
    </span>
  );
  return (
    <div className={ROW}>
      <div className={nameClass(line)}>{line.label}</div>
      <div
        ref={box}
        className={`relative h-6 leading-6 max-wide:col-span-full max-wide:row-start-2 max-wide:mb-2 ${typeClasses['figure-sm']} ${weight(line)}`}
        style={{ minWidth: figureWidth(text) }}
      >
        <Fill line={line} className="absolute inset-y-0 left-0" />
        <span className="leading-6">{label}</span>
        <span aria-hidden="true" className="absolute inset-0 leading-6 text-surface" style={{ clipPath: `inset(0 ${percent(1 - end)} 0 0)` }}>
          {label}
        </span>
      </div>
      <div className={SHARE}>{line.share}</div>
    </div>
  );
}

function VariantB({ line, tall }: { readonly line: Line; readonly tall: boolean }): ReactNode {
  return (
    <div className={ROW}>
      <div className={nameClass(line)}>{line.label}</div>
      <div className="max-wide:col-span-full max-wide:row-start-2 max-wide:mb-2 max-wide:h-2">
        <Fill line={line} className={`h-2 ${tall ? 'wide:h-6' : 'wide:h-3'}`} />
      </div>
      <div className={`${AMOUNT} ${weight(line)}`}>{formatAmount(line.amount as Money)}</div>
      <div className={SHARE}>{line.share}</div>
    </div>
  );
}

function VariantC({ line }: { readonly line: Line }): ReactNode {
  return (
    <div className={ROW}>
      <div className={nameClass(line)}>{line.label}</div>
      <div className={`${AMOUNT} ${weight(line)}`}>{formatAmount(line.amount as Money)}</div>
      <div className={SHARE}>{line.share}</div>
      <div className="col-span-full mb-2 h-1">
        <Fill line={line} className="h-1" />
      </div>
    </div>
  );
}

type Look = { readonly variant: Variant; readonly tall: boolean };

function LineView({ line, look }: { readonly line: Line; readonly look: Look }): ReactNode {
  if (look.variant === 'A') return <VariantA line={line} />;
  if (look.variant === 'B') return <VariantB line={line} tall={look.tall} />;
  return <VariantC line={line} />;
}

const gridClass = (variant: Variant): string => `grid gap-x-2.5 ${GRID[variant]} ${typeClasses['body-sm']}`;

function SectionPanel({ section, look, placement }: { readonly section: Section; readonly look: Look; readonly placement: string }): ReactNode {
  const id = useId();
  const [closed, setClosed] = useState<readonly string[]>([]);
  const scale = Math.max(0, ...section.rows.flatMap((row) => [row.total, ...(row.accounts ?? []).map(({ total }) => total)]));
  const share = (amount: number): string => formatShare(shareOfTotal(amount as Money, section.total as Money));
  const lineOf = (name: ReactNode, amount: number, style: Line['style']): Line => ({
    label: name, amount, share: share(amount), kind: section.kind, scale, style,
  });
  return (
    <div className={`${PANEL} ${placement}`}>
      <Band accountType={section.kind} id={id} className="mb-2 px-3 py-2" />
      <div className={gridClass(look.variant)}>
        {section.rows.flatMap((row) => {
          if (row.accounts === undefined) return [<LineView key={row.name} look={look} line={lineOf(row.name, row.total, 'account')} />];
          const open = !closed.includes(row.name);
          const toggle = (
            <GroupToggle name={row.name} expanded={open} controls="" onToggle={() => { setClosed(open ? [...closed, row.name] : closed.filter((name) => name !== row.name)); }} />
          );
          return [
            <LineView key={row.name} look={look} line={lineOf(toggle, row.total, 'group')} />,
            ...(open ? row.accounts.map(({ name, total }) => <LineView key={`${row.name}/${name}`} look={look} line={lineOf(name, total, 'grouped')} />) : []),
          ];
        })}
        <div className={TOTAL}>
          <span>{section.totalLabel}</span>
          <span className={AMOUNT}>{formatAmount(section.total as Money)}</span>
        </div>
      </div>
    </div>
  );
}

function TotalsPanel({ report, look, placement }: { readonly report: Report; readonly look: Look; readonly placement: string }): ReactNode {
  const { left, right } = report;
  const income = left.kind === 'expense';
  const [first, second] = income ? [right, left] : [left, right];
  const net = first.total - second.total;
  const scale = Math.max(0, first.total, second.total, net);
  return (
    <div className={`${PANEL} ${placement}`}>
      <div className={`mb-2 ${PANEL_TITLE}`}>Totals</div>
      <div className={gridClass(look.variant)}>
        {[first, second].map(({ totalLabel, total, kind }) => (
          <LineView key={kind} look={look} line={{ label: totalLabel, amount: total, kind, scale, style: 'account' }} />
        ))}
        <LineView look={look} line={{ label: <span className="block py-2">{report.result}</span>, amount: net, kind: 'net', scale, style: 'group' }} />
      </div>
    </div>
  );
}

const rowCount = ({ rows }: Section): number => rows.reduce((count, row) => count + 1 + (row.accounts?.length ?? 0), 1);

export function ReportBarsPrototype(): ReactNode {
  const query = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const asked = query.get('variant');
  const variant: Variant = asked === 'A' || asked === 'C' ? asked : 'B';
  const page = query.get('report') === 'balance' ? 'balance' : 'income';
  const data = query.get('data') === 'edge' ? 'edge' : 'typical';
  const tall = query.get('height') !== '12';
  const set = (name: string, value: string): void => {
    const next = new URLSearchParams(query);
    next.set(name, value);
    router.replace(`${path}?${next.toString()}`, { scroll: false });
  };
  const step = (by: number): void => {
    const keys = Object.keys(VARIANTS);
    set('variant', keys[(keys.indexOf(variant) + by + keys.length) % keys.length] ?? 'B');
  };
  useEffect(() => {
    const press = (event: KeyboardEvent): void => {
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', press);
    return () => { window.removeEventListener('keydown', press); };
  });
  const report = REPORTS[`${page}-${data}`];
  if (report === undefined) return null;
  const placement = PLACEMENT[rowCount(report.left) < rowCount(report.right) ? 'left' : 'right'];
  const look = { variant, tall };
  const button = 'rounded-control px-2 py-1 hover:bg-ground-dark-hover';
  return (
    <div className="flex min-h-screen flex-col wide:flex-row">
      <LeaveGuardProvider>
        <Sidebar signOut={() => Promise.resolve()} />
        <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 pb-32 wide:px-14 wide:py-10 wide:pb-32">
          <h1 className={PAGE_HEADING}>{report.title}</h1>
          <div key={`${page}-${data}`} className={STATEMENT_COLUMNS}>
            <SectionPanel section={report.left} look={look} placement={placement.left} />
            <SectionPanel section={report.right} look={look} placement={placement.right} />
            <TotalsPanel report={report} look={look} placement={placement.totals} />
          </div>
        </main>
      </LeaveGuardProvider>
      <div data-testid="switcher" className={`fixed bottom-3 left-1/2 z-30 flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1 rounded-control bg-ground-dark px-2 py-1 text-text-on-dark shadow-lg ${typeClasses['body-sm']}`}>
        <button type="button" className={button} aria-label="Previous variant" onClick={() => { step(-1); }}>←</button>
        <span className="font-semibold">{variant} ({VARIANTS[variant]})</span>
        <button type="button" className={button} aria-label="Next variant" onClick={() => { step(1); }}>→</button>
        <button type="button" className={button} onClick={() => { set('report', page === 'income' ? 'balance' : 'income'); }}>page: {page}</button>
        <button type="button" className={button} onClick={() => { set('data', data === 'edge' ? 'typical' : 'edge'); }}>data: {data}</button>
        {variant === 'B' ? <button type="button" className={button} onClick={() => { set('height', tall ? '12' : '24'); }}>bar: {tall ? '24px' : '12px'}</button> : null}
      </div>
    </div>
  );
}

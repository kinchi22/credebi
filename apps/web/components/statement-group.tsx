'use client';

import { type AccountGroupId, type AccountId, type Money } from '@repo/contracts';
import { ChevronIcon } from '@repo/ui';
import { type ReactNode, useId, useState } from 'react';
import { AmountRow } from './amount-row';
import { type FigureWidths } from './report-bar';
import { type ReportBarKind } from './report-bar-classes';
import { ReportBar } from './report-bar-view';

const CONTROL = 'flex w-full items-center gap-1 py-2 text-left font-semibold';
const CHEVRON = 'inline-flex shrink-0 text-text-muted';

export type StatementGroupAccount = {
  readonly account: AccountId;
  readonly name: string;
  readonly total: Money;
  readonly href: string | undefined;
};

export type KeepCollapsed = (group: AccountGroupId, collapsed: boolean) => Promise<void>;

export type SectionBars = {
  readonly kind: ReportBarKind;
  readonly scale: number;
  readonly figureWidths: FigureWidths;
};

export type StatementGroupProps = {
  readonly group: AccountGroupId;
  readonly name: string;
  readonly total: Money;
  readonly typeTotal: Money;
  readonly accounts: readonly StatementGroupAccount[];
  readonly collapsed: boolean;
  readonly keep: KeepCollapsed;
  readonly bars: SectionBars;
};

export type GroupExpansion = { readonly expanded: boolean; readonly toggle: () => void };

export function useGroupExpansion(group: AccountGroupId, collapsed: boolean, keep: KeepCollapsed): GroupExpansion {
  const [expanded, setExpanded] = useState(!collapsed);
  const toggle = (): void => {
    const next = !expanded;
    setExpanded(next);
    keep(group, !next).catch(() => undefined);
  };
  return { expanded, toggle };
}

export type GroupToggleProps = {
  readonly name: string;
  readonly expanded: boolean;
  readonly controls: string;
  readonly onToggle: () => void;
};

export function GroupToggle({ name, expanded, controls, onToggle }: GroupToggleProps): ReactNode {
  return (
    <button type="button" aria-expanded={expanded} aria-controls={controls} onClick={onToggle} className={CONTROL}>
      <span className="min-w-0">{name}</span>
      <span className={`${CHEVRON} ${expanded ? 'rotate-90' : ''}`}>
        <ChevronIcon />
      </span>
    </button>
  );
}

export function StatementGroup({ group, name, total, typeTotal, accounts, collapsed, keep, bars }: StatementGroupProps): ReactNode {
  const id = useId();
  const { expanded, toggle } = useGroupExpansion(group, collapsed, keep);
  const rows = accounts.map((account) => ({ ...account, id: `${id}${account.account}` }));

  return (
    <>
      <AmountRow
        label={
          <GroupToggle
            name={name}
            expanded={expanded}
            controls={rows.map((row) => row.id).join(' ')}
            onToggle={toggle}
          />
        }
        amount={total}
        shareOf={typeTotal}
        variant="group"
        bar={<ReportBar variant={bars.kind} amount={total} scale={bars.scale} />}
        figureWidths={bars.figureWidths}
      />
      {rows.map((row) => (
        <AmountRow
          key={row.account}
          id={row.id}
          hidden={!expanded}
          label={row.name}
          amount={row.total}
          shareOf={typeTotal}
          variant="grouped"
          href={row.href}
          bar={<ReportBar variant={bars.kind} amount={row.total} scale={bars.scale} />}
          figureWidths={bars.figureWidths}
        />
      ))}
    </>
  );
}

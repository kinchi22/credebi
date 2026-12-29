import {
  type AccountId,
  type Money,
  type StatementAccountOutput,
  type StatementGroupOutput,
  type StatementSectionOutput,
} from '@repo/contracts';
import { PANEL, PANEL_TITLE } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { type ReactNode, useId } from 'react';
import { AmountRow } from './amount-row';
import { FixedMark } from './fixed-mark';
import { SUBGRID } from './budget-row-classes';
import { figureWidthsOf, scaleOfAmounts, scaleOfSection, scaleWithBreaksOfSection } from './report-bar';
import { type ReportAccountType } from './report-bar-classes';
import { type StatementColumn, totalsUnder } from './statement-columns';
import { SkeletonLine, SkeletonRowsPanel, SkeletonSection } from './skeleton';
import { type KeepCollapsed, StatementGroup } from './statement-group';
import { MUTED_TEXT } from './text-classes';
import { Band } from './type-band';

const TABLE = `grid w-full [--name-column:min(166px,40%)] ${typeClasses['body-sm']}`;
const SECTION_COLUMNS =
  'grid-cols-[minmax(0,1fr)_auto_auto] wide:@[20rem]:grid-cols-[minmax(0,var(--name-column))_minmax(0,1fr)_auto_auto]';
const TOTALS_COLUMNS = 'grid-cols-[minmax(0,1fr)_auto] wide:@[20rem]:grid-cols-[minmax(0,var(--name-column))_minmax(0,1fr)_auto]';
const CAPTION = `col-span-full mb-2 text-left ${PANEL_TITLE}`;
export const STATEMENT_COLUMNS = 'flex flex-col gap-4 split:grid split:grid-cols-2 split:grid-rows-[auto_1fr] split:items-start';

type Placement = { readonly left: string; readonly right: string; readonly totals: string };

export const PLACEMENT: Readonly<Record<StatementColumn, Placement>> = {
  left: {
    left: 'split:col-start-1 split:row-start-1',
    right: 'split:col-start-2 split:row-span-2 split:row-start-1',
    totals: 'split:col-start-1 split:row-start-2',
  },
  right: {
    left: 'split:col-start-1 split:row-span-2 split:row-start-1',
    right: 'split:col-start-2 split:row-start-1',
    totals: 'split:col-start-2 split:row-start-2',
  },
};

type ShownAccount = StatementAccountOutput & { readonly fixed?: boolean };

type ShownRow = ShownAccount | (Omit<StatementGroupOutput, 'accounts'> & { accounts: ShownAccount[] });

type ShownSection = Omit<StatementSectionOutput, 'rows'> & { readonly rows: ShownRow[] };

export type SectionPart = {
  readonly key: string;
  readonly label: ReactNode;
  readonly mark?: ReactNode;
  readonly amount: Money;
};

export type StatementSectionTable = {
  readonly accountType: ReportAccountType;
  readonly totalLabel: string;
  readonly shareLabel: string;
  readonly section: ShownSection;
  readonly parts?: readonly SectionPart[];
  readonly hrefOf?: (account: AccountId) => string;
};

export type ScaleBreaks = { readonly note: string };

type SectionTableProps = StatementSectionTable & {
  readonly placement: string;
  readonly keep: KeepCollapsed;
  readonly scaleBreaks: ScaleBreaks | undefined;
};

function SectionTable({ accountType, totalLabel, shareLabel, section, parts = [], hrefOf, placement, keep, scaleBreaks }: SectionTableProps): ReactNode {
  const id = useId();
  const t = useTranslations('statementTable');
  const { scale, hasBreak } =
    scaleBreaks === undefined ? { scale: scaleOfSection(section), hasBreak: false } : scaleWithBreaksOfSection(section);
  const bars = { kind: accountType, scale, hasBreak, figureWidths: figureWidthsOf(section) };
  return (
    <div className={`${PANEL} @container ${placement}`}>
      <table className={`${TABLE} ${SECTION_COLUMNS}`}>
        <caption className="col-span-full mb-2">
          <Band accountType={accountType} id={id} className="px-3 py-2" />
        </caption>
        <thead>
          <tr>
            <th scope="col" className="sr-only">
              {t('account')}
            </th>
            <th aria-hidden="true" />
            <th scope="col" className="sr-only">
              {t('amount')}
            </th>
            <th scope="col" className="sr-only">
              {shareLabel}
            </th>
          </tr>
        </thead>
        <tbody className={SUBGRID}>
          {section.rows.map((row) =>
            row.kind === 'account' ? (
              <AmountRow
                key={row.account}
                label={row.name}
                mark={row.fixed === true ? <FixedMark /> : null}
                amount={row.total}
                shareOf={section.total}
                href={hrefOf?.(row.account)}
                bars={bars}
              />
            ) : (
              <StatementGroup
                key={row.group}
                group={row.group}
                name={row.name}
                total={row.total}
                typeTotal={section.total}
                collapsed={row.collapsed}
                keep={keep}
                bars={bars}
                accounts={row.accounts.map(({ account, name, total, fixed = false }) => ({
                  account,
                  name,
                  total,
                  fixed,
                  href: hrefOf?.(account),
                }))}
              />
            ),
          )}
        </tbody>
        <tfoot className={SUBGRID}>
          <AmountRow label={totalLabel} amount={section.total} variant="total" bars={{ ...bars, kind: 'none' }} />
          {parts.map(({ key, label, mark, amount }) => (
            <AmountRow
              key={key}
              label={label}
              mark={mark}
              amount={amount}
              shareOf={section.total}
              variant="part"
              bars={{ ...bars, kind: 'none' }}
            />
          ))}
        </tfoot>
      </table>
      {hasBreak ? (
        <p aria-hidden="true" className={`mt-2 ${MUTED_TEXT}`}>
          {scaleBreaks?.note}
        </p>
      ) : null}
    </div>
  );
}

export type StatementTotalsTable = {
  readonly caption: string;
  readonly rows: readonly { readonly label: string; readonly amount: Money; readonly kind: ReportAccountType }[];
  readonly result: { readonly label: string; readonly amount: Money };
};

export type StatementTablesProps = {
  readonly left: StatementSectionTable;
  readonly right: StatementSectionTable;
  readonly totals: StatementTotalsTable;
  readonly keep: KeepCollapsed;
  readonly scaleBreaks?: ScaleBreaks;
};

export function StatementTables({ left, right, totals, keep, scaleBreaks }: StatementTablesProps): ReactNode {
  const placement = PLACEMENT[totalsUnder(left.section, right.section)];
  const scale = scaleOfAmounts([...totals.rows, totals.result].map(({ amount }) => amount));

  return (
    <div className={STATEMENT_COLUMNS}>
      <SectionTable {...left} placement={placement.left} keep={keep} scaleBreaks={scaleBreaks} />
      <SectionTable {...right} placement={placement.right} keep={keep} scaleBreaks={scaleBreaks} />
      <div className={`${PANEL} @container ${placement.totals}`}>
        <table className={`${TABLE} ${TOTALS_COLUMNS}`}>
          <caption className={CAPTION}>{totals.caption}</caption>
          <tbody className={SUBGRID}>
            {totals.rows.map(({ label, amount, kind }) => (
              <AmountRow key={label} label={label} amount={amount} bars={{ kind, scale }} />
            ))}
            <AmountRow
              label={totals.result.label}
              amount={totals.result.amount}
              variant="total"
              bars={{ kind: 'net', scale }}
            />
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StatementSkeletonRow(): ReactNode {
  return (
    <div className="flex min-h-control items-center gap-3">
      <SkeletonLine className="w-2/5" />
      <SkeletonLine className="ml-auto w-1/5" />
      <SkeletonLine className="w-10" />
    </div>
  );
}

const SKELETON_HEADING = <SkeletonLine className="w-1/3" />;

type StatementSkeletonProps = { readonly title: string };

export function StatementSkeleton({ title }: StatementSkeletonProps): ReactNode {
  const t = useTranslations();
  const { left, right, totals } = PLACEMENT.left;
  return (
    <SkeletonSection message={t('sectionState.loading', { section: title })} className={STATEMENT_COLUMNS}>
      <SkeletonRowsPanel heading={SKELETON_HEADING} className={left} row={StatementSkeletonRow} />
      <SkeletonRowsPanel heading={SKELETON_HEADING} className={right} row={StatementSkeletonRow} />
      <SkeletonRowsPanel heading={SKELETON_HEADING} className={totals} />
    </SkeletonSection>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import {
  type AccountId,
  type AccountType,
  type ChartOutput,
  type EntryFormMode,
  type PostedEntry,
  type Side,
  type OfferedTitle,
  type PostedLine,
} from '@repo/contracts';
import { CheckIcon, ChevronIcon, Panel, PANEL_BLEED } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import Link from 'next/link';
import { type ReactNode, type RefObject, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatAmount } from './amount';
import { DeleteEntry, type DeleteEntryAction } from './delete-entry';
import { EditEntry, type EditEntryAction } from './edit-entry';
import { BARE_ICON_BUTTON, ENTRY_LIST_ROW, ROW_ICON_BUTTON } from './control-classes';
import { nameForExpansion } from './entry-expansion-names';
import { accountTypesIn, entryExpansion, linesOn, SIDES, type AccountTypes, type HeldOpen } from './entry-lines';
import { SIDE_TONE } from './side-classes';
import { ACCOUNT_LINK, MUTED_TEXT } from './text-classes';
import { CuedAccount, useCuedAccountName } from './type-band';

export type EntryControls = {
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly entryFormMode: EntryFormMode;
  readonly editEntry: EditEntryAction;
  readonly deleteEntry: DeleteEntryAction;
};

export type EntryListProps = {
  readonly entries: readonly PostedEntry[];
  readonly controls: EntryControls;
  readonly heldOpen?: HeldOpen;
  readonly accountHref?: (account: AccountId) => string;
  readonly standIn?: boolean;
  readonly footer?: ReactNode;
  readonly selection?: RowSelection | undefined;
  readonly toolbar?: ReactNode;
  readonly startWith?: ((id: string) => void) | undefined;
  readonly startBy?: 'icon' | 'row';
};

export type RowSelection = {
  readonly variant: 'A' | 'B' | 'C';
  readonly selected: ReadonlySet<string>;
  readonly toggle: (id: string) => void;
};

const CREDIT_DIVIDER = '@list:border-l @list:border-l-border';

const SIDE_RULE = 'border-t-[1.5px]';

const LINE_AMOUNT = `ml-auto shrink-0 whitespace-nowrap text-right ${typeClasses.figure}`;

const SIDE_HEADING_GRID: Readonly<Record<Side, string>> = {
  debit: `col-start-1 row-start-2 ${SIDE_RULE} px-4 pt-2`,
  credit: `col-start-1 row-start-4 mt-2 @list:col-start-2 @list:row-start-2 @list:mt-0 ${SIDE_RULE} px-4 pt-2 ${CREDIT_DIVIDER}`,
};

const SIDE_LINES_GRID: Readonly<Record<Side, string>> = {
  debit: 'col-start-1 row-start-3 px-4 pb-1',
  credit: `col-start-1 row-start-5 @list:col-start-2 @list:row-start-3 px-4 pb-1 ${CREDIT_DIVIDER}`,
};

const COMPACT_LINES: Readonly<Record<Side, string>> = {
  debit: '@max-list:row-start-2 @max-list:border-t-[1.5px] @max-list:pt-1 @max-list:pr-2 @max-list:pl-0',
  credit:
    '@max-list:col-start-2 @max-list:row-start-2 @max-list:border-t-[1.5px] @max-list:border-l @max-list:border-l-border @max-list:pt-1 @max-list:pr-0 @max-list:pl-2',
};

const COMPACT_HIDDEN = '@max-list:sr-only';

const SIDE_HEADING = `${typeClasses.label} leading-5`;

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const markedAs = (marked: boolean, testId: string): string | undefined => (marked ? testId : undefined);

function SideHeadings({ named, compact }: { readonly named: boolean; readonly compact: boolean }): ReactNode {
  const t = useTranslations();
  return (
    <div role={named ? 'row' : undefined} aria-hidden={named ? undefined : true} className="contents">
      {SIDES.map((side) => (
        <span
          key={side}
          role={named ? 'columnheader' : undefined}
          className={`${SIDE_HEADING_GRID[side]} ${SIDE_HEADING} ${SIDE_TONE[side].edge} ${SIDE_TONE[side].text} ${compact ? COMPACT_HIDDEN : ''}`}
        >
          {t(`sides.${side}`)}
        </span>
      ))}
    </div>
  );
}

function SideLine({
  line,
  accountType,
  compact,
  marked,
  href,
}: {
  readonly line: PostedLine;
  readonly accountType: AccountType | undefined;
  readonly compact: boolean;
  readonly marked: boolean;
  readonly href: string | undefined;
}): ReactNode {
  const cuedName = useCuedAccountName();
  const name = <span className="min-w-0 wrap-anywhere">{line.accountName}</span>;
  const account =
    accountType === undefined ? (
      name
    ) : (
      <CuedAccount accountType={accountType} side={line.side}>
        {name}
      </CuedAccount>
    );
  const message = accountType === undefined ? undefined : cuedName(line.accountName, accountType, line.side);
  return (
    <li
      data-testid={markedAs(marked, 'entry-line')}
      aria-label={href === undefined ? message : undefined}
      className="flex items-baseline gap-x-3 py-1"
    >
      {href === undefined ? (
        account
      ) : (
        <Link href={href} aria-label={message} className={`${ACCOUNT_LINK} min-w-0`}>
          {account}
        </Link>
      )}{' '}
      <span className={`${LINE_AMOUNT} ${SIDE_TONE[line.side].text} ${compact ? COMPACT_HIDDEN : ''}`}>
        {formatAmount(line.amount)}
      </span>
    </li>
  );
}

function SideLines({
  entry,
  side,
  accountTypes,
  compact,
  marked,
  accountHref,
}: {
  readonly entry: PostedEntry;
  readonly side: Side;
  readonly accountTypes: AccountTypes;
  readonly compact: boolean;
  readonly marked: boolean;
  readonly accountHref: ((account: AccountId) => string) | undefined;
}): ReactNode {
  return (
    <div
      role="cell"
      className={`min-w-0 ${SIDE_LINES_GRID[side]} ${SIDE_TONE[side].edge} ${compact ? COMPACT_LINES[side] : ''}`}
    >
      <ul>
        {linesOn(entry, side).map((line, index) => (
          <SideLine
            key={index}
            line={line}
            accountType={accountTypes.get(line.account)}
            compact={compact}
            marked={marked}
            href={accountHref?.(line.account)}
          />
        ))}
      </ul>
    </div>
  );
}

type SelfToggle = {
  readonly expanded: boolean;
  readonly toggle: () => void;
  readonly rowgroup: RefObject<HTMLDivElement | null>;
};

function useSelfToggle(): SelfToggle {
  const [expanded, setExpanded] = useState(false);
  const rowgroup = useRef<HTMLDivElement>(null);
  const expandedNow = useRef(false);
  const toggleAtOnce = (): void => {
    setExpanded((current) => !current);
  };
  const toggle = (): void => {
    const wasExpanded = expandedNow.current;
    expandedNow.current = !wasExpanded;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches || !('startViewTransition' in document)) {
      toggleAtOnce();
      return;
    }
    const clear = rowgroup.current === null ? undefined : nameForExpansion(rowgroup.current, window.innerHeight, wasExpanded);
    const transition = document.startViewTransition(() => {
      flushSync(toggleAtOnce);
    });
    transition.finished.catch(() => undefined).finally(() => clear?.());
  };
  return {
    expanded,
    toggle,
    rowgroup,
  };
}

function ListedEntry({
  entry,
  headsColumns,
  controls,
  accountTypes,
  held,
  marked,
  accountHref,
  selection,
  startWith,
  startBy,
}: {
  readonly startBy: 'icon' | 'row';
  readonly startWith: ((id: string) => void) | undefined;
  readonly selection: RowSelection | undefined;
  readonly entry: PostedEntry;
  readonly headsColumns: boolean;
  readonly controls: EntryControls;
  readonly accountTypes: AccountTypes;
  readonly held: boolean | undefined;
  readonly marked: boolean;
  readonly accountHref: ((account: AccountId) => string) | undefined;
}): ReactNode {
  const t = useTranslations();
  const selfToggle = useSelfToggle();
  const { toggle, rowgroup } = selfToggle;
  const { open: expanded, toggles: expandable } = entryExpansion(entry, held, selfToggle.expanded);
  const compact = !expanded;
  const isSelected = selection?.selected.has(entry.id) ?? false;
  const selectLabel = `Select ${entry.entryDate} ${entry.title === '' ? entry.memo : entry.title}`;
  const checkbox = (className: string): ReactNode => (
    <input
      type="checkbox"
      data-select
      aria-label={selectLabel}
      checked={isSelected}
      onChange={() => selection?.toggle(entry.id)}
      className={`size-5 accent-accent ${className}`}
    />
  );
  const rowSelectClass =
    selection === undefined
      ? startWith !== undefined && startBy === 'row'
        ? 'cursor-pointer'
        : ''
      : `cursor-pointer select-none ${selection.variant === 'A' ? 'pl-12!' : ''} ${
          isSelected
            ? selection.variant === 'B'
              ? 'bg-accent/12 shadow-[inset_4px_0_0_var(--color-accent)] hover:bg-accent/15'
              : 'bg-accent/8'
            : ''
        }`;
  return (
    <div
      ref={rowgroup}
      role="rowgroup"
      data-testid={markedAs(marked, 'entry')}
      onPointerDown={
        selection === undefined && startWith !== undefined
          ? (event) => {
              if (event.pointerType !== 'touch') return;
              const timer = window.setTimeout(() => { startWith(entry.id); }, 500);
              const stop = (): void => { window.clearTimeout(timer); };
              event.currentTarget.addEventListener('pointerup', stop, { once: true });
              event.currentTarget.addEventListener('pointermove', stop, { once: true });
              event.currentTarget.addEventListener('pointercancel', stop, { once: true });
            }
          : undefined
      }
      onClick={
        selection === undefined
          ? startWith !== undefined && startBy === 'row'
            ? (event) => {
                if ((event.target as HTMLElement).closest('input, button, a')) return;
                if ((window.getSelection()?.toString() ?? '') !== '') return;
                startWith(entry.id);
              }
            : undefined
          : (event) => {
              if ((event.target as HTMLElement).closest('input, button, a')) return;
              selection.toggle(entry.id);
            }
      }
      className={`${rowSelectClass} ${PANEL_BLEED} relative grid grid-cols-1 @list:grid-cols-2 ${compact ? '@max-list:grid-cols-2' : ''} ${expandable ? '@max-list:pb-6' : ''} ${ENTRY_LIST_ROW} hover:bg-surface-hover ${typeClasses['body-dense']}`}
    >
      {selection?.variant === 'A' ? checkbox('absolute top-4 left-4') : null}
      {selection?.variant === 'B' ? checkbox('sr-only') : null}
      {selection === undefined && startWith !== undefined && startBy === 'row' ? (
        <input
          type="checkbox"
          aria-label={selectLabel}
          checked={false}
          onChange={() => { startWith(entry.id); }}
          className="sr-only"
        />
      ) : null}
      <div role="row" className="contents">
        <div
          role="cell"
          className="col-span-full row-start-1 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 pb-2"
        >
          <p
            className={`contents @list:col-start-1 @list:row-start-1 @list:flex @list:min-w-0 @list:items-baseline @list:gap-x-3.5 ${typeClasses['body-sm']}`}
          >
            <time
              dateTime={entry.entryDate}
              className={`${typeClasses.date} col-start-1 row-start-1 shrink-0 text-text-muted`}
            >
              {entry.entryDate}
            </time>{' '}
            <span className="contents @list:flex @list:min-w-0 @list:grow @list:flex-wrap @list:items-baseline @list:gap-x-2">
              {entry.title === '' ? null : (
                <>
                  <span className="col-start-1 row-start-2 self-baseline font-semibold wrap-anywhere">
                    {entry.title}
                  </span>{' '}
                </>
              )}
              {entry.memo === '' ? null : (
                <span className="col-span-full row-start-3 min-w-0 wrap-anywhere text-text-muted">
                  {entry.memo}
                </span>
              )}
            </span>{' '}
            <span className="col-start-2 row-start-2 shrink-0 self-baseline justify-self-end">
              <span className="sr-only">{t('entryList.total')} </span>
              <span data-testid={markedAs(marked, 'entry-total')} className={`${typeClasses.figure} font-medium`}>
                {formatAmount(entry.total)}
              </span>
            </span>
          </p>
          <div className="col-start-2 row-start-1 flex items-start gap-x-2 justify-self-end">
            {selection === undefined ? (
              <>
                {startWith === undefined || startBy === 'row' ? null : (
                  <button
                    type="button"
                    aria-label={selectLabel}
                    onClick={() => { startWith(entry.id); }}
                    className={ROW_ICON_BUTTON}
                  >
                    <span className="inline-flex size-4 items-center justify-center rounded-full ring-[1.5px] ring-current">
                      <span className="flex scale-75"><CheckIcon /></span>
                    </span>
                  </button>
                )}
                <EditEntry
                  entry={entry}
                  chart={controls.chart}
                  titles={controls.titles}
                  entryFormMode={controls.entryFormMode}
                  action={controls.editEntry}
                />
                <DeleteEntry entry={entry} action={controls.deleteEntry} />
              </>
            ) : selection.variant === 'C' ? (
              checkbox('')
            ) : null}
          </div>
        </div>
      </div>
      <SideHeadings named={headsColumns} compact={compact} />
      <div role="row" className="contents">
        {SIDES.map((side) => (
          <SideLines
            key={side}
            entry={entry}
            side={side}
            accountTypes={accountTypes}
            compact={compact}
            marked={marked}
            accountHref={accountHref}
          />
        ))}
      </div>
      {expandable ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={t('entryList.expand', {
            date: entry.entryDate,
            entry: entry.title === '' ? entry.memo : entry.title,
          })}
          onClick={toggle}
          className={`absolute bottom-0 left-1/2 h-6 w-11 -translate-x-1/2 @list:hidden ${BARE_ICON_BUTTON}`}
        >
          <span className={`flex ${expanded ? '-rotate-90' : 'rotate-90'}`}>
            <ChevronIcon />
          </span>
        </button>
      ) : null}
    </div>
  );
}


export function EntryList({ entries, controls, heldOpen, accountHref, standIn = false, footer, selection, toolbar, startWith, startBy = 'icon' }: EntryListProps): ReactNode {
  const t = useTranslations();
  const accountTypes = accountTypesIn(controls.chart);
  return (
    <Panel title={t('entryList.title')} titleHidden>
      {toolbar}
      {entries.length === 0 ? (
        <p className={MUTED_TEXT}>{t('entryList.empty')}</p>
      ) : (
        <div role="table" aria-label={t('entryList.title')} className="@container">
          {entries.map((entry, index) => (
            <ListedEntry
              key={entry.id}
              entry={entry}
              headsColumns={index === 0}
              controls={controls}
              accountTypes={accountTypes}
              held={heldOpen?.get(entry.id)}
              marked={!standIn}
              accountHref={selection === undefined ? accountHref : undefined}
              selection={selection}
              startWith={startWith}
              startBy={startBy}
            />
          ))}
        </div>
      )}
      {footer}
    </Panel>
  );
}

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
import { ChevronIcon, PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { GuardedLink } from './guarded-link';
import { type ReactNode, type RefObject, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { formatAmount } from './amount';
import { type DeleteEntryAction } from './delete-entry';
import { type EditEntryAction } from './edit-entry';
import { EntryActions } from './entry-actions';
import { type AddEntryTemplateAction } from './entry-template-dialog';
import { BARE_ICON_BUTTON, ENTRY_BLEED, ENTRY_CARD, ENTRY_INSET, ENTRY_LIST_GAP, ENTRY_SIDE } from './control-classes';
import { rangeOfActivation, shiftOfSpace, startsSelection } from './entry-selection';
import { applyWithinPatience } from './entry-expansion-patience';
import { nameForExpansion } from './entry-expansion-names';
import { accountTypesIn, entryExpansion, linesOn, SIDES, type AccountTypes, type HeldOpen } from './entry-lines';
import { SIDE_TONE } from './side-classes';
import { ACCOUNT_LINK, MUTED_TEXT } from './text-classes';
import { CLEAR_OF_TOP_BAR } from './top-bar-classes';
import { CuedAccount, useCuedAccountName } from './type-band';

export type EntryControls = {
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly entryFormMode: EntryFormMode;
  readonly editEntry: EditEntryAction;
  readonly deleteEntry: DeleteEntryAction;
  readonly addEntryTemplate: AddEntryTemplateAction;
};

export type EntryRowActions = Pick<EntryControls, 'editEntry' | 'deleteEntry' | 'addEntryTemplate'>;

export type EntryListProps = {
  readonly entries: readonly PostedEntry[];
  readonly controls: EntryControls;
  readonly heldOpen?: HeldOpen;
  readonly accountHref?: ((account: AccountId) => string) | undefined;
  readonly standIn?: boolean;
  readonly footer?: ReactNode;
  readonly selection?: RowSelection;
  readonly emptyText?: string;
};

export type RowSelection = {
  readonly selected: ReadonlySet<PostedEntry['id']>;
  readonly toggle: (id: PostedEntry['id']) => void;
  readonly selectRange: (id: PostedEntry['id']) => void;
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

const WIDE_HIDDEN = '@list:sr-only';

const WIDE_RULE = '@list:border-t-[1.5px] @list:pt-1';

const SIDE_HEADING = `${typeClasses.label} leading-5`;

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const SELECTED_ENTRY =
  'bg-surface-selected hover:bg-surface-selected-hover before:absolute before:-inset-y-px before:-left-px before:w-4 before:rounded-l-panel before:bg-accent before:[clip-path:inset(0_0.75rem_0_0)]';

const UNSELECTED_ENTRY = 'hover:bg-surface-hover';

const SELECT_CHECKBOX =
  'pointer-events-none absolute top-3 left-1 size-4 opacity-0 accent-accent focus:opacity-100';

const markedAs = (marked: boolean, testId: string): string | undefined => (marked ? testId : undefined);

function SideHeadings({ named, compact }: { readonly named: boolean; readonly compact: boolean }): ReactNode {
  const t = useTranslations();
  return (
    <div role={named ? 'row' : undefined} aria-hidden={named ? undefined : true} className="contents">
      {SIDES.map((side) => (
        <span
          key={side}
          role={named ? 'columnheader' : undefined}
          className={`${SIDE_HEADING_GRID[side]} ${SIDE_HEADING} ${SIDE_TONE[side].edge} ${SIDE_TONE[side].text} ${WIDE_HIDDEN} ${compact ? COMPACT_HIDDEN : ''}`}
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
        <GuardedLink href={href} aria-label={message} className={`${ACCOUNT_LINK} min-w-0`}>
          {account}
        </GuardedLink>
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
      className={`min-w-0 ${SIDE_LINES_GRID[side]} ${SIDE_TONE[side].edge} ${WIDE_RULE} ${compact ? COMPACT_LINES[side] : ''}`}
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
    applyWithinPatience({
      start: (update) => document.startViewTransition(update),
      apply: () => {
        flushSync(toggleAtOnce);
      },
      wait: (run, ms) => {
        const timer = setTimeout(run, ms);
        return () => {
          clearTimeout(timer);
        };
      },
      done: () => clear?.(),
    });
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
}: {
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
  const spaceShift = useRef<boolean | null>(null);
  const { toggle, rowgroup } = selfToggle;
  const { open: expanded, toggles: expandable } = entryExpansion(entry, held, selfToggle.expanded);
  const compact = !expanded;
  const selecting = selection !== undefined && selection.selected.size > 0;
  const isSelected = selection?.selected.has(entry.id) ?? false;
  const heading = entry.title === '' ? entry.memo : entry.title;
  return (
    <div
      ref={rowgroup}
      role="rowgroup"
      data-testid={markedAs(marked, 'entry')}
      data-entry={entry.id}
      onMouseDown={
        selection === undefined
          ? undefined
          : (event) => {
              if (!event.shiftKey || !(event.target instanceof Element) || !startsSelection(event.target)) return;
              event.preventDefault();
              window.getSelection()?.removeAllRanges();
            }
      }
      onClick={
        selection === undefined
          ? undefined
          : (event) => {
              if (!(event.target instanceof Element) || !startsSelection(event.target)) return;
              if (event.shiftKey) selection.selectRange(entry.id);
              else selection.toggle(entry.id);
            }
      }
      className={`${ENTRY_CARD} relative grid ${CLEAR_OF_TOP_BAR} grid-cols-1 @list:grid-cols-2 ${compact ? '@max-list:grid-cols-2' : ''} ${expandable ? '@max-list:pb-6' : ''} ${selection === undefined ? '' : 'cursor-pointer'} ${isSelected ? SELECTED_ENTRY : UNSELECTED_ENTRY} ${typeClasses['body-dense']}`}
    >
      <div role="row" className="contents">
        <div
          role="cell"
          className="col-span-full row-start-1 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-2 gap-y-1 pb-2"
        >
          {selection === undefined ? null : (
            <input
              type="checkbox"
              aria-label={t('entryList.select', { date: entry.entryDate, entry: heading })}
              checked={isSelected}
              onKeyDown={(event) => {
                spaceShift.current = shiftOfSpace(event, spaceShift.current);
              }}
              onBlur={() => {
                spaceShift.current = null;
              }}
              onChange={(event) => {
                const range = rangeOfActivation(spaceShift.current, event.nativeEvent);
                spaceShift.current = null;
                if (range) selection.selectRange(entry.id);
                else selection.toggle(entry.id);
              }}
              className={SELECT_CHECKBOX}
            />
          )}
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
            {selecting ? null : (
              <EntryActions
                entry={entry}
                chart={controls.chart}
                titles={controls.titles}
                entryFormMode={controls.entryFormMode}
                editEntry={controls.editEntry}
                deleteEntry={controls.deleteEntry}
                addEntryTemplate={controls.addEntryTemplate}
              />
            )}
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
            accountHref={selecting ? undefined : accountHref}
          />
        ))}
      </div>
      {expandable ? (
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={t('entryList.expand', { date: entry.entryDate, entry: heading })}
          onClick={toggle}
          className={`absolute -bottom-px left-1/2 h-6 w-11 -translate-x-1/2 @list:hidden ${BARE_ICON_BUTTON}`}
        >
          <span className={`flex ${expanded ? '-rotate-90' : 'rotate-90'}`}>
            <ChevronIcon />
          </span>
        </button>
      ) : null}
    </div>
  );
}


export function EntryList({
  entries,
  controls,
  heldOpen,
  accountHref,
  standIn = false,
  footer,
  selection,
  emptyText,
}: EntryListProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const accountTypes = accountTypesIn(controls.chart);
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className="sr-only">
        {t('entryList.title')}
      </h2>
      {entries.length === 0 ? (
        <p className={`${PANEL} ${MUTED_TEXT}`}>{emptyText ?? t('entryList.empty')}</p>
      ) : (
        <div className={`@container ${ENTRY_SIDE} ${ENTRY_INSET}`}>
          <div role="table" aria-label={t('entryList.title')} className={`${ENTRY_BLEED} ${ENTRY_LIST_GAP}`}>
            {entries.map((entry, index) => (
              <ListedEntry
                key={entry.id}
                entry={entry}
                headsColumns={index === 0}
                controls={controls}
                accountTypes={accountTypes}
                held={heldOpen?.get(entry.id)}
                marked={!standIn}
                accountHref={accountHref}
                selection={selection}
              />
            ))}
          </div>
        </div>
      )}
      {footer}
    </section>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { createPortal } from 'react-dom';
import { accountsIn } from '@repo/contracts';
import { selectionSummary } from '@repo/core/entries';
import { PencilIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { formatAmount } from './amount';
import { BulkEditPrototype } from './bulk-edit-prototype-dialog';
import { ON_DARK_FOCUS, QUIET_ON_DARK } from './control-classes';
import { DeleteSelectedEntries, type DeleteEntriesAction, type SelectionDeleted } from './delete-selected-entries';
import { EntryList, type EntryListProps } from './entry-list';
import { TypeTile } from './type-band';
import { type OpenableDialog } from './use-modal-dialog';
import { useHydrated } from './use-hydrated';
import {
  leavesOnEscape,
  noSelection,
  selectionAfterAll,
  selectionAfterRange,
  selectionAfterToggle,
  selectionAmong,
  selectionWithout,
  type Selection,
} from './entry-selection';

const SHEET =
  'fixed inset-x-3 bottom-3 z-10 flex flex-col rounded-panel bg-ground-dark text-text-on-dark shadow-lift wide:inset-x-auto wide:right-6 wide:bottom-6 wide:w-88';

const SHEET_BUTTON = `rounded-control px-3 py-2 ${QUIET_ON_DARK} ${ON_DARK_FOCUS} ${typeClasses['body-sm']}`;

const NETS_ID = 'selection-nets';

const useSheetClearance = (sheet: RefObject<HTMLElement | null>, active: boolean): number => {
  const [clearance, setClearance] = useState(0);
  useLayoutEffect(() => {
    const element = sheet.current;
    if (!active || element === null) return undefined;
    const measure = (): void => {
      setClearance(Math.ceil(element.offsetHeight + parseFloat(getComputedStyle(element).bottom)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [sheet, active]);
  return clearance;
};

const focusPageHeading = (): void => {
  const heading = document.querySelector<HTMLElement>('h1');
  if (heading === null) return;
  heading.tabIndex = -1;
  heading.addEventListener(
    'blur',
    () => {
      heading.removeAttribute('tabindex');
    },
    { once: true },
  );
  heading.focus();
};

export type SelectableEntryListProps = Omit<EntryListProps, 'selection' | 'accountHref'> & {
  readonly deleteEntries: DeleteEntriesAction;
  readonly accountHref: EntryListProps['accountHref'];
};

const nameOf = (entry: EntryListProps['entries'][number]): string =>
  `${entry.entryDate} ${entry.title === '' ? entry.memo : entry.title}`;

export function SelectableEntryList({ deleteEntries, accountHref, ...props }: SelectableEntryListProps): ReactNode {
  const t = useTranslations();
  const { entries } = props;
  const [outcome, setOutcome] = useState('');
  const [chosen, setChosen] = useState<Selection>(noSelection);
  const current = useMemo(() => selectionAmong(chosen, entries), [chosen, entries]);
  if (current !== chosen) setChosen(current);
  const { selected } = current;
  const count = selected.size;
  const selecting = count > 0;
  const [listed, setListed] = useState(false);
  const hydrated = useHydrated();
  const sheet = useRef<HTMLElement>(null);
  const bulkEdit = useRef<OpenableDialog>(null);
  const clearance = useSheetClearance(sheet, selecting);
  if (!selecting && listed) setListed(false);
  const summary = useMemo(
    () => selectionSummary(entries.filter((entry) => selected.has(entry.id)), { accounts: accountsIn(props.controls.chart) }),
    [entries, selected, props.controls.chart],
  );

  const changeSelection = (next: Selection): void => {
    setOutcome('');
    setChosen(next);
  };

  const deleted = (result: SelectionDeleted): void => {
    if (result.outcome === 'deleted') {
      setOutcome(t('entryList.selection.deleted', { count }));
      setChosen(noSelection);
      focusPageHeading();
    } else if (result.outcome === 'refused') {
      setOutcome(
        t('entryList.selection.refused', {
          entries: entries
            .filter((entry) => result.refused.has(entry.id))
            .map(nameOf)
            .join(', '),
        }),
      );
      const remaining = selectionWithout(current, result.refused);
      setChosen(remaining);
      if (remaining.selected.size === 0) focusPageHeading();
    } else {
      setOutcome(t('entryList.selection.failed'));
    }
  };

  useEffect(() => {
    if (!selecting) return undefined;
    const leave = (event: KeyboardEvent): void => {
      if (leavesOnEscape(event, document.querySelector('dialog[open]') !== null)) changeSelection(noSelection);
    };
    document.addEventListener('keydown', leave);
    return () => {
      document.removeEventListener('keydown', leave);
    };
  }, [selecting]);

  return (
    <>
      <EntryList
        {...props}
        accountHref={accountHref}
        selection={{
          selected,
          toggle: (id) => {
            changeSelection(selectionAfterToggle(current, id));
          },
          selectRange: (id) => {
            changeSelection(selectionAfterRange(current, entries, id));
          },
        }}
      />
      {hydrated
        ? createPortal(
            <>
              <p role="status" className="sr-only">
                {selecting
                  ? summary.ok
                    ? t('entryList.selection.announced', { count: String(count), total: formatAmount(summary.value.total) })
                    : t('entryList.selection.announcedUnavailable', { count: String(count) })
                  : ''}
              </p>
              <p role="status" className="sr-only">
                {outcome}
              </p>
            </>,
            document.body,
          )
        : null}
      <BulkEditPrototype
        ref={bulkEdit}
        entries={entries.filter((entry) => selected.has(entry.id))}
        chart={props.controls.chart}
        onSaved={(changed) => {
          setOutcome(`${String(changed)} ${changed === 1 ? 'entry' : 'entries'} changed.`);
          setChosen(noSelection);
          focusPageHeading();
        }}
        onGone={(gone) => {
          const remaining = selectionWithout(current, gone);
          setChosen(remaining);
          if (remaining.selected.size > 0) return;
          setOutcome(`Nothing was changed. These entries are already changed, deleted or gone, and are no longer selected: ${entries.filter((entry) => gone.has(entry.id)).map(nameOf).join(', ')}`);
          focusPageHeading();
        }}
      />
      {selecting ? (
        <>
          <div aria-hidden style={{ height: clearance }} />
          <section ref={sheet} aria-label={t('entryList.selection.title')} className={SHEET}>
            <div className={`flex items-baseline justify-between gap-3 px-4 pt-4 ${typeClasses['body-sm']}`}>
              <p>{t('entryList.selection.count', { count: String(count) })}</p>
              {summary.ok ? (
                <p>
                  <span className="sr-only">{t('entryList.selection.total')} </span>
                  <span className={`${typeClasses.figure} font-medium`}>{formatAmount(summary.value.total)}</span>{' '}
                </p>
              ) : (
                <p>{t('entryList.selection.unavailable')}</p>
              )}
            </div>
            {summary.ok ? (
              <div className="px-2 pt-1">
                <button
                  type="button"
                  aria-expanded={listed}
                  aria-controls={NETS_ID}
                  onClick={() => {
                    setListed(!listed);
                  }}
                  className={SHEET_BUTTON}
                >
                  {t('entryList.selection.accounts', { count: summary.value.balances.length })}
                </button>
                {listed ? (
                  <ul id={NETS_ID} className={`flex max-h-48 flex-col gap-1 overflow-y-auto px-2 pb-1 ${typeClasses['body-sm']}`}>
                    {summary.value.balances.map(({ account, name, accountType, balance }) => (
                      <li key={account} className="flex items-center gap-2">
                        <TypeTile accountType={accountType} />
                        <span className="min-w-0 flex-1 truncate">{name}</span>
                        <span className={`${typeClasses.figure} shrink-0`}>{formatAmount(balance)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            {outcome === '' ? null : (
              <p aria-hidden className={`px-4 pt-1 ${typeClasses['body-sm']}`}>
                {outcome}
              </p>
            )}
            <div className="flex items-center justify-between gap-1 px-2 py-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    changeSelection(selectionAfterAll(current, entries));
                  }}
                  className={SHEET_BUTTON}
                >
                  {t('entryList.selection.selectAll', { count: String(entries.length) })}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    changeSelection(noSelection);
                  }}
                  className={SHEET_BUTTON}
                >
                  {t('entryList.selection.clear')}
                </button>
              </div>
              <DeleteSelectedEntries
                ids={[...selected]}
                total={summary.ok ? summary.value.total : undefined}
                action={deleteEntries}
                onDeleted={deleted}
                before={
                  <button
                    type="button"
                    aria-label={`Edit ${String(count)} selected ${count === 1 ? 'entry' : 'entries'}`}
                    onClick={(event) => {
                      bulkEdit.current?.open(event.currentTarget);
                    }}
                    className={`inline-flex size-9 items-center justify-center rounded-control ${QUIET_ON_DARK} ${ON_DARK_FOCUS}`}
                  >
                    <PencilIcon />
                  </button>
                }
              />
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}

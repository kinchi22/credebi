'use client';

import { useTranslations } from 'next-intl';
import { accountsIn } from '@repo/contracts';
import { selectionSummary } from '@repo/core/entries';
import { typeClasses } from '@repo/ui/type-classes';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { ON_DARK_FOCUS, QUIET_ON_DARK } from './control-classes';
import { EntryList, type EntryListProps } from './entry-list';
import { TypeTile } from './type-band';
import { allSelected, leavesOnEscape, selectionAfterToggle, selectionAmong, type EntryKey } from './entry-selection';

const SHEET =
  'fixed inset-x-3 bottom-3 z-10 flex flex-col rounded-panel bg-ground-dark text-text-on-dark shadow-lift wide:inset-x-auto wide:right-6 wide:bottom-6 wide:w-88';

const SHEET_BUTTON = `rounded-control px-3 py-2 ${QUIET_ON_DARK} ${ON_DARK_FOCUS} ${typeClasses['body-sm']}`;

const NETS_ID = 'selection-nets';

const SHEET_CLEARANCE = 'h-28';

export function SelectableEntryList(props: Omit<EntryListProps, 'selection'>): ReactNode {
  const t = useTranslations();
  const { entries } = props;
  const [chosen, setChosen] = useState<ReadonlySet<EntryKey>>(new Set());
  const selected = useMemo(() => selectionAmong(chosen, entries), [chosen, entries]);
  if (selected.size !== chosen.size) setChosen(selected);
  const count = selected.size;
  const selecting = count > 0;
  const [listed, setListed] = useState(false);
  if (!selecting && listed) setListed(false);
  const summary = useMemo(
    () => selectionSummary(entries.filter((entry) => selected.has(entry.id)), { accounts: accountsIn(props.controls.chart) }),
    [entries, selected, props.controls.chart],
  );

  useEffect(() => {
    if (!selecting) return undefined;
    const leave = (event: KeyboardEvent): void => {
      if (leavesOnEscape(event, document.querySelector('dialog[open]') !== null)) setChosen(new Set());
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
        selection={{
          selected,
          toggle: (id) => {
            setChosen(selectionAfterToggle(selected, id));
          },
        }}
      />
      <p role="status" className="sr-only">
        {selecting
          ? summary.ok
            ? t('entryList.selection.announced', { count: String(count), total: formatAmount(summary.value.total) })
            : t('entryList.selection.announcedUnavailable', { count: String(count) })
          : ''}
      </p>
      {selecting ? (
        <>
          <div aria-hidden className={SHEET_CLEARANCE} />
          <section aria-label={t('entryList.selection.title')} className={SHEET}>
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
            <div className="flex items-center gap-1 px-2 py-2">
              <button
                type="button"
                onClick={() => {
                  setChosen(allSelected(entries));
                }}
                className={SHEET_BUTTON}
              >
                {t('entryList.selection.selectAll', { count: String(entries.length) })}
              </button>
              <button
                type="button"
                onClick={() => {
                  setChosen(new Set());
                }}
                className={SHEET_BUTTON}
              >
                {t('entryList.selection.clear')}
              </button>
            </div>
          </section>
        </>
      ) : null}
    </>
  );
}

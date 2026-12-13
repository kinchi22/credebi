'use client';

import { useTranslations } from 'next-intl';
import { typeClasses } from '@repo/ui/type-classes';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ON_DARK_FOCUS, QUIET_ON_DARK } from './control-classes';
import { EntryList, type EntryListProps } from './entry-list';
import { allSelected, leavesOnEscape, selectionAfterToggle, selectionAmong, type EntryKey } from './entry-selection';

const SHEET =
  'fixed inset-x-3 bottom-3 z-10 flex flex-col rounded-panel bg-ground-dark text-text-on-dark shadow-lift wide:inset-x-auto wide:right-6 wide:bottom-6 wide:w-88';

const SHEET_BUTTON = `rounded-control px-3 py-2 ${QUIET_ON_DARK} ${ON_DARK_FOCUS} ${typeClasses['body-sm']}`;

const SHEET_CLEARANCE = 'h-28';

export function SelectableEntryList(props: Omit<EntryListProps, 'selection'>): ReactNode {
  const t = useTranslations();
  const { entries } = props;
  const [chosen, setChosen] = useState<ReadonlySet<EntryKey>>(new Set());
  const selected = useMemo(() => selectionAmong(chosen, entries), [chosen, entries]);
  if (selected.size !== chosen.size) setChosen(selected);
  const count = selected.size;
  const selecting = count > 0;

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
        {selecting ? t('entryList.selection.count', { count: String(count) }) : ''}
      </p>
      {selecting ? (
        <>
          <div aria-hidden className={SHEET_CLEARANCE} />
          <section aria-label={t('entryList.selection.title')} className={SHEET}>
            <p className={`px-4 pt-4 ${typeClasses['body-sm']}`}>{t('entryList.selection.count', { count: String(count) })}</p>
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

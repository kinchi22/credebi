'use client';

import { useTranslations } from 'next-intl';
import { type ChartOutput, type EntryFormMode, type OfferedTitle, type PostedEntry } from '@repo/contracts';
import { EllipsisIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { ROW_ICON_BUTTON } from './control-classes';
import { DeleteEntry, type DeleteEntryAction, type DeleteEntryHandle } from './delete-entry';
import { EditEntry, type EditEntryAction, type EditEntryHandle } from './edit-entry';
import { DOWN_STEPS } from './roving-focus';
import { useDismissOutside, type Containing } from './use-dismiss-outside';

export type EntryActionsProps = {
  readonly entry: PostedEntry;
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly entryFormMode: EntryFormMode;
  readonly editEntry: EditEntryAction;
  readonly deleteEntry: DeleteEntryAction;
};

type Item = 'edit' | 'delete';

const ITEMS: readonly Item[] = ['edit', 'delete'];

const ITEM_CLASSES = `flex h-control items-center px-3 text-left ${typeClasses['body-sm']} text-text hover:bg-surface-hover focus-visible:bg-surface-hover`;

export function EntryActions({
  entry,
  chart,
  titles,
  entryFormMode,
  editEntry,
  deleteEntry,
}: EntryActionsProps): ReactNode {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const choices = useRef<(HTMLButtonElement | null)[]>([]);
  const editing = useRef<EditEntryHandle>(null);
  const deleting = useRef<DeleteEntryHandle>(null);
  const menuId = useId();
  const anchorName = `--${menuId.replaceAll(/[^a-zA-Z0-9_-]/g, '')}`;

  const [together] = useState<{ readonly current: Containing }>(() => ({
    current: {
      contains: (node) => button.current?.contains(node) === true || menu.current?.contains(node) === true,
    },
  }));
  const dismiss = useCallback((): void => {
    setOpen(false);
  }, []);
  useDismissOutside(open, together, dismiss);

  useEffect(() => {
    if (open) choices.current[0]?.focus();
  }, [open]);

  const close = (): void => {
    setOpen(false);
    button.current?.focus();
  };

  const choose = (item: Item): void => {
    setOpen(false);
    (item === 'edit' ? editing : deleting).current?.open(button.current);
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Tab') {
      setOpen(false);
      return;
    }
    const step = DOWN_STEPS[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const focused = choices.current.findIndex((choice) => choice === document.activeElement);
    choices.current[step(Math.max(focused, 0), ITEMS.length)]?.focus();
  };

  return (
    <>
      <button
        ref={(element) => {
          button.current = element;
          element?.style.setProperty('anchor-name', anchorName);
        }}
        type="button"
        aria-label={t('entryList.actions')}
        aria-haspopup
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => {
          setOpen((shown) => !shown);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
        className={ROW_ICON_BUTTON}
      >
        <EllipsisIcon />
      </button>
      {open
        ? createPortal(
            <div
              ref={menu}
              id={menuId}
              role="menu"
              aria-label={t('entryList.actions')}
              onKeyDown={onMenuKeyDown}
              className="fixed z-10 mt-1.5 flex min-w-40 max-w-[calc(100vw-1rem)] flex-col rounded-control border border-border bg-surface py-1"
              style={{
                positionAnchor: anchorName,
                top: 'anchor(bottom)',
                right: 'anchor(right)',
                positionTryFallbacks: 'flip-block, flip-inline, flip-block flip-inline',
              }}
            >
              {ITEMS.map((item, index) => (
                <button
                  key={item}
                  ref={(choice) => {
                    choices.current[index] = choice;
                  }}
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  onClick={() => {
                    choose(item);
                  }}
                  className={ITEM_CLASSES}
                >
                  {t(item === 'edit' ? 'editEntry.open' : 'deleteEntry.open')}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
      <EditEntry
        ref={editing}
        entry={entry}
        chart={chart}
        titles={titles}
        entryFormMode={entryFormMode}
        action={editEntry}
      />
      <DeleteEntry ref={deleting} entry={entry} action={deleteEntry} />
    </>
  );
}

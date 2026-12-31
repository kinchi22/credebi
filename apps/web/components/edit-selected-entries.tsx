'use client';

import { useTranslations } from 'next-intl';
import { type DomainErrorCode, type EditEntriesInput, type EntryId, type PostedEntry } from '@repo/contracts';
import { checkedMemo, checkedTitle, editedDraft, type EntriesChange } from '@repo/core/entries';
import { ChevronIcon, PencilIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useCallback, useId, useMemo, useState, useTransition, type ReactNode } from 'react';
import { CloseButton } from './close-button';
import { BUTTON, CONTROL, ON_DARK_FOCUS, PRIMARY_BUTTON, QUIET_ON_DARK } from './control-classes';
import { DiscardChanges } from './discard-changes';
import { useUnsavedInput } from './leave-guard';
import { SheetBar } from './sheet';
import { DANGER_TEXT, LINK, MUTED_TEXT } from './text-classes';
import { useChangeGuard } from './use-change-guard';
import { useModalDialog } from './use-modal-dialog';

export type EntriesEdit =
  | { readonly outcome: 'edited'; readonly changed: number }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

export type EditEntriesAction = (ids: readonly EntryId[], change: EditEntriesInput['change']) => Promise<EntriesEdit>;

export type EditSelectedEntriesProps = {
  readonly entries: readonly PostedEntry[];
  readonly action: EditEntriesAction;
  readonly onEdited: (changed: number) => void;
};

const PARTS = ['title', 'memo'] as const;

type Part = (typeof PARTS)[number];

type TextInput = { readonly clears: boolean; readonly text: string };

type Input = Readonly<Partial<Record<Part, TextInput>>>;

const OPENED: TextInput = { clears: false, text: '' };

const textOf = (input: TextInput | undefined): string | undefined => {
  if (input === undefined) return undefined;
  if (input.clears) return '';
  return input.text.trim() === '' ? undefined : input.text;
};

const changeOf = (input: Input): EntriesChange => ({ title: textOf(input.title), memo: textOf(input.memo) });

const CHECKS = { title: checkedTitle, memo: checkedMemo } as const;

const tooLong = (part: Part, change: EntriesChange): boolean => !CHECKS[part](change[part] ?? '').ok;

const TRIGGER = `inline-flex size-9 items-center justify-center rounded-control ${QUIET_ON_DARK} ${ON_DARK_FOCUS}`;

const RADIO = 'size-4 shrink-0 accent-accent-text';

const readChange = (form: HTMLFormElement): unknown => form.dataset['change'];

type TextRowProps = {
  readonly part: Part;
  readonly entries: readonly PostedEntry[];
  readonly input: TextInput | undefined;
  readonly refused: boolean;
  readonly onInput: (input: TextInput | undefined) => void;
};

function TextRow({ part, entries, input, refused, onInput }: TextRowProps): ReactNode {
  const t = useTranslations('editEntries');
  const id = useId();
  const [returned, setReturned] = useState(false);

  if (input === undefined) {
    const values = new Set(entries.map((entry) => entry[part]));
    const [only = ''] = values;
    const now =
      values.size > 1
        ? t(`fields.${part}.different`, { count: values.size })
        : only === ''
          ? t(`fields.${part}.empty`, { entries: entries.length })
          : t(`fields.${part}.same`, { entries: entries.length, value: only });
    return (
      <li className="border-b border-border last:border-b-0">
        <button
          type="button"
          aria-label={t(`fields.${part}.change`)}
          aria-describedby={`${id}-now`}
          autoFocus={returned}
          onClick={() => {
            setReturned(true);
            onInput(OPENED);
          }}
          className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-hover wide:px-6"
        >
          <span className={`w-24 shrink-0 font-medium ${typeClasses['body-sm']}`}>{t(`fields.${part}.label`)}</span>
          <span id={`${id}-now`} className={`min-w-0 flex-1 ${MUTED_TEXT}`}>
            <span className="block">{t('unchanged')}</span>
            <span className="block truncate">{now}</span>
          </span>
          <span className="shrink-0 text-text-muted">
            <ChevronIcon />
          </span>
        </button>
      </li>
    );
  }

  return (
    <li className="border-b border-l-4 border-border border-l-accent bg-surface-selected last:border-b-0">
      <div role="group" aria-labelledby={`${id}-label`} className={`flex flex-col gap-2 py-3 pr-4 pl-3 wide:pr-6 wide:pl-5 ${typeClasses['body-sm']}`}>
        <div className="flex items-baseline justify-between gap-3">
          <span id={`${id}-label`} className="font-semibold">{t(`fields.${part}.label`)}</span>
          <button
            type="button"
            aria-label={t(`fields.${part}.leave`)}
            onClick={() => {
              onInput(undefined);
            }}
            className={LINK}
          >
            {t('leaveUnchanged')}
          </button>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="radio"
            name={id}
            aria-label={t(`fields.${part}.set`)}
            checked={!input.clears}
            onChange={() => {
              onInput({ ...input, clears: false });
            }}
            className={RADIO}
          />
          <input
            type="text"
            autoFocus
            aria-label={t(`fields.${part}.label`)}
            aria-invalid={refused}
            aria-describedby={refused ? `${id}-refusal` : undefined}
            placeholder={t(`fields.${part}.placeholder`)}
            value={input.text}
            onChange={(event) => {
              onInput({ clears: false, text: event.target.value });
            }}
            className={`${CONTROL} min-w-0 flex-1 ${input.clears ? 'opacity-50' : ''}`}
          />
        </div>
        {refused ? (
          <p id={`${id}-refusal`} role="alert" className={DANGER_TEXT}>
            {t(`fields.${part}.tooLong`)}
          </p>
        ) : null}
        <label className="flex min-h-8 items-center gap-2">
          <input
            type="radio"
            name={id}
            aria-label={t(`fields.${part}.clear`)}
            checked={input.clears}
            onChange={() => {
              onInput({ ...input, clears: true });
            }}
            className={RADIO}
          />
          {t(`fields.${part}.clear`)}
        </label>
      </div>
    </li>
  );
}

export function EditSelectedEntries({ entries, action, onEdited }: EditSelectedEntriesProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const [input, setInput] = useState<Input>({});
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();
  const dialog = useModalDialog({ closesWhenWide: false });
  const guard = useChangeGuard(dialog, pending, readChange);
  const { changed } = guard;
  const unsaved = useMemo(
    () => (dialog.open ? { kind: 'editedEntry' as const, dirty: changed } : undefined),
    [dialog.open, changed],
  );
  useUnsavedInput(unsaved);

  const change = changeOf(input);
  const changing = entries.filter((entry) => editedDraft(entry, change) !== undefined).length;
  const savable = changing > 0 && !PARTS.some((part) => tooLong(part, change)) && !pending;
  const count = entries.length;

  const open = useCallback(
    (opener: HTMLElement) => {
      setInput({});
      setFailed(false);
      dialog.show(opener);
    },
    [dialog],
  );

  const save = (): void => {
    if (!savable) return;
    setFailed(false);
    startTransition(async () => {
      const result = await action(
        entries.map((entry) => entry.id),
        change,
      ).catch((): EntriesEdit => ({ outcome: 'rejected', code: 'DEPENDENCY_UNAVAILABLE' }));
      if (result.outcome === 'edited') {
        dialog.close();
        onEdited(result.changed);
      } else {
        startTransition(() => {
          setFailed(true);
        });
      }
    });
  };

  return (
    <>
      <button
        type="button"
        aria-label={t('entryList.selection.edit', { count })}
        onClick={(event) => {
          open(event.currentTarget);
        }}
        className={TRIGGER}
      >
        <PencilIcon />
      </button>
      <dialog
        {...guard.dialogProps}
        tabIndex={-1}
        aria-labelledby={titleId}
        className="m-0 h-full max-h-none w-full max-w-none border-0 bg-surface p-0 text-text outline-none backdrop:bg-ground-dark/60 wide:m-auto wide:h-fit wide:max-h-[calc(100dvh-4rem)] wide:w-lg wide:rounded-panel wide:border wide:border-border"
      >
        {dialog.open ? (
          <form
            noValidate
            data-change={JSON.stringify(change)}
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
            className="flex h-full flex-col wide:h-auto wide:max-h-[calc(100dvh-4rem)]"
          >
            <SheetBar titleId={titleId} title={t('editEntries.title', { count })}>
              <CloseButton label={t('editEntries.close')} onClose={guard.requestClose} disabled={pending} />
            </SheetBar>
            <fieldset disabled={pending} className="m-0 min-h-0 min-w-0 grow overflow-y-auto border-0 p-0">
              <ul>
                {PARTS.map((part) => (
                  <TextRow
                    key={part}
                    part={part}
                    entries={entries}
                    input={input[part]}
                    refused={tooLong(part, change)}
                    onInput={(next) => {
                      setInput((current) => ({ ...current, [part]: next }));
                    }}
                  />
                ))}
              </ul>
            </fieldset>
            {failed ? (
              <p role="alert" className={`shrink-0 border-t border-danger px-4 py-3 wide:px-6 ${DANGER_TEXT}`}>
                {t('editEntries.failed')}
              </p>
            ) : null}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3 wide:px-6">
              <p role="status" className={typeClasses['body-sm']}>
                {t('editEntries.count', { changing, selected: count })}
              </p>
              <div className="flex gap-3">
                <button type="button" onClick={guard.requestClose} disabled={pending} className={`${BUTTON} max-wide:hidden`}>
                  {t('editEntries.cancel')}
                </button>
                <button type="submit" disabled={!savable} className={PRIMARY_BUTTON}>
                  {pending ? t('editEntries.pending') : t('editEntries.save')}
                </button>
              </div>
            </div>
          </form>
        ) : null}
      </dialog>
      <DiscardChanges dialog={guard.discard} body={t('discardChanges.entries')} onDiscard={guard.discardChanges} />
    </>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import {
  ENTRY_FORM_FIELDS,
  type AccountOutput,
  type DomainErrorCode,
  type EditEntriesInput,
  type EntryId,
  type PostedEntry,
  type RefusedEntries,
} from '@repo/contracts';
import { editedDraft } from '@repo/core/entries';
import { ChevronIcon, PencilIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useId, useMemo, useState, useTransition, type ReactNode } from 'react';
import { AccountCombobox } from './account-combobox';
import { CloseButton } from './close-button';
import {
  BUTTON,
  CHOSEN_SEGMENT,
  CONTROL,
  DATE_CONTROL,
  ON_DARK_FOCUS,
  PRIMARY_BUTTON,
  QUIET_ON_DARK,
  SEGMENT,
  SEGMENT_RADIO,
  UNCHOSEN_SEGMENT,
} from './control-classes';
import { DayInput } from './day-input';
import { DiscardChanges } from './discard-changes';
import { namesOf } from './entry-name';
import {
  changeOf,
  inputHeld,
  namedAccounts,
  PARTS,
  tooLong,
  type ChangeInput,
  type Part,
  type ReplacementInput,
  type TextInput,
} from './entries-change-input';
import { useUnsavedInput } from './leave-guard';
import { useListReadAgain } from './use-list-read-again';
import { goneIds, refusalGroups, type RefusalGroup } from './refusal-groups';
import { SheetBar } from './sheet';
import { DANGER_TEXT, LINK, MUTED_TEXT } from './text-classes';
import { TypeTile } from './type-band';
import { useChangeGuard } from './use-change-guard';
import { useModalDialog } from './use-modal-dialog';

export type EntriesEdit =
  | { readonly outcome: 'edited'; readonly changed: number }
  | {
      readonly outcome: 'refused';
      readonly refused: RefusedEntries['refused'];
    }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

export type EditEntriesAction = (ids: readonly EntryId[], change: EditEntriesInput['change']) => Promise<EntriesEdit>;

export type EditSelectedEntriesProps = {
  readonly entries: readonly PostedEntry[];
  readonly accounts: readonly AccountOutput[];
  readonly action: EditEntriesAction;
  readonly onEdited: (changed: number) => void;
  readonly onGone: (gone: ReadonlySet<EntryId>, announcement: string) => void;
};

const DAY_FIELD = 'date';

const ACCOUNT_FIELD = 'account';

type Field = Part | typeof DAY_FIELD | typeof ACCOUNT_FIELD;

type Notice = readonly RefusalGroup[];

const OPENED: TextInput = { clears: false, text: '' };

const TRIGGER = `inline-flex size-9 items-center justify-center rounded-control ${QUIET_ON_DARK} ${ON_DARK_FOCUS}`;

const RADIO = 'size-4 shrink-0 accent-accent-text';

const readChange = (form: HTMLFormElement): unknown => form.dataset['change'];

type RowProps = {
  readonly entries: readonly PostedEntry[];
};

type ClosedRowProps = {
  readonly field: Field;
  readonly now: string;
  readonly returned: boolean;
  readonly onOpen: () => void;
};

function useValuesNow(field: Part | typeof DAY_FIELD, values: readonly string[]): string {
  const t = useTranslations('editEntries');
  const distinct = new Set(values);
  const [only = ''] = distinct;
  if (distinct.size > 1) return t(`fields.${field}.different`, { count: distinct.size });
  return only === '' && field !== DAY_FIELD
    ? t(`fields.${field}.empty`, { entries: values.length })
    : t(`fields.${field}.same`, { entries: values.length, value: only });
}

function ClosedRow({ field, now, returned, onOpen }: ClosedRowProps): ReactNode {
  const t = useTranslations('editEntries');
  const id = useId();
  return (
    <li className="border-b border-border last:border-b-0">
      <button
        type="button"
        aria-label={t(`fields.${field}.change`)}
        aria-describedby={id}
        autoFocus={returned}
        onClick={onOpen}
        className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-hover wide:px-6"
      >
        <span className={`w-24 shrink-0 font-medium ${typeClasses['body-sm']}`}>{t(`fields.${field}.label`)}</span>
        <span id={id} className={`min-w-0 flex-1 ${MUTED_TEXT}`}>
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

type OpenRowProps = {
  readonly field: Field;
  readonly labelFor?: string;
  readonly onLeave: () => void;
  readonly children: ReactNode;
};

function OpenRow({ field, labelFor, onLeave, children }: OpenRowProps): ReactNode {
  const t = useTranslations('editEntries');
  const id = useId();
  const Label = labelFor === undefined ? 'span' : 'label';
  return (
    <li className="border-b border-l-4 border-border border-l-accent bg-surface-selected last:border-b-0">
      <div role="group" aria-labelledby={id} className={`flex flex-col gap-2 py-3 pr-4 pl-3 wide:pr-6 wide:pl-5 ${typeClasses['body-sm']}`}>
        <div className="flex items-baseline justify-between gap-3">
          <Label id={id} htmlFor={labelFor} className="font-semibold">{t(`fields.${field}.label`)}</Label>
          <button type="button" aria-label={t(`fields.${field}.leave`)} onClick={onLeave} className={LINK}>
            {t('leaveUnchanged')}
          </button>
        </div>
        {children}
      </div>
    </li>
  );
}

const focusInput = (element: HTMLDivElement | null): void => {
  element?.querySelector('input')?.focus();
};

type DayRowProps = RowProps & {
  readonly day: string | undefined;
  readonly onDay: (day: string | undefined) => void;
  readonly onUnusable: (unusable: boolean) => void;
};

function DayRow({ entries, day, onDay, onUnusable }: DayRowProps): ReactNode {
  const id = useId();
  const [returned, setReturned] = useState(false);
  const now = useValuesNow(
    DAY_FIELD,
    entries.map((entry) => entry.entryDate),
  );

  if (day === undefined) {
    return (
      <ClosedRow
        field={DAY_FIELD}
        now={now}
        returned={returned}
        onOpen={() => {
          setReturned(true);
          onDay('');
        }}
      />
    );
  }

  return (
    <OpenRow
      field={DAY_FIELD}
      labelFor={id}
      onLeave={() => {
        onUnusable(false);
        onDay(undefined);
      }}
    >
      <div ref={focusInput}>
        <DayInput id={id} name={ENTRY_FORM_FIELDS.entryDate} day={day} onDay={onDay} onUnusable={onUnusable} className={DATE_CONTROL} />
      </div>
    </OpenRow>
  );
}

type TextRowProps = RowProps & {
  readonly part: Part;
  readonly input: TextInput | undefined;
  readonly refused: boolean;
  readonly onInput: (input: TextInput | undefined) => void;
};

function TextRow({ part, entries, input, refused, onInput }: TextRowProps): ReactNode {
  const t = useTranslations('editEntries');
  const id = useId();
  const [returned, setReturned] = useState(false);
  const now = useValuesNow(
    part,
    entries.map((entry) => entry[part]),
  );

  if (input === undefined) {
    return (
      <ClosedRow
        field={part}
        now={now}
        returned={returned}
        onOpen={() => {
          setReturned(true);
          onInput(OPENED);
        }}
      />
    );
  }

  return (
    <OpenRow
      field={part}
      onLeave={() => {
        onInput(undefined);
      }}
    >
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
    </OpenRow>
  );
}

const CHIP =
  'relative flex min-h-9 max-w-full rounded-control border border-border bg-surface has-checked:border-transparent';

type AccountRowProps = RowProps & {
  readonly accounts: readonly AccountOutput[];
  readonly input: ReplacementInput | undefined;
  readonly onInput: (change: (current: ReplacementInput | undefined) => ReplacementInput | undefined) => void;
};

function AccountRow({ entries, accounts, input, onInput }: AccountRowProps): ReactNode {
  const t = useTranslations('editEntries');
  const id = useId();
  const [returned, setReturned] = useState(false);
  const named = namedAccounts(entries, accounts);

  if (input === undefined) {
    return (
      <ClosedRow
        field={ACCOUNT_FIELD}
        now={t('fields.account.named', { count: named.length })}
        returned={returned}
        onOpen={() => {
          setReturned(true);
          onInput(() => ({}));
        }}
      />
    );
  }

  return (
    <OpenRow
      field={ACCOUNT_FIELD}
      onLeave={() => {
        onInput(() => undefined);
      }}
    >
      <p id={`${id}-replaced`}>{t('fields.account.replaced')}</p>
      <div role="radiogroup" aria-labelledby={`${id}-replaced`} className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto p-1">
        {named.map(({ account, entries: naming }, index) => (
          <label key={account.id} className={CHIP}>
            <input
              type="radio"
              name={id}
              autoFocus={index === 0}
              aria-label={t('fields.account.chip', { name: account.name, entries: naming })}
              checked={input.from === account.id}
              onChange={() => {
                onInput((current) => ({ ...current, from: account.id }));
              }}
              className={SEGMENT_RADIO}
            />
            <span
              className={`flex min-w-0 items-center gap-2 ${SEGMENT} ${input.from === account.id ? `font-semibold ${CHOSEN_SEGMENT}` : UNCHOSEN_SEGMENT}`}
            >
              <TypeTile accountType={account.accountType} />
              <span className="min-w-0 wrap-anywhere text-text">{account.name}</span>
              <span>{naming}</span>
            </span>
          </label>
        ))}
      </div>
      <AccountCombobox
        id={`${id}-to`}
        label={t('fields.account.with')}
        accounts={accounts}
        defaultValue={input.to}
        placeholder={t('fields.account.placeholder')}
        notChosen={t('fields.account.notChosen')}
        escapeLeaves
        listAbove
        onSettle={(account) => {
          onInput((current) => (current === undefined ? current : { ...current, to: account?.id }));
        }}
      />
    </OpenRow>
  );
}

type RefusalProps = {
  readonly notice: Notice;
};

function Refusal({ notice }: RefusalProps): ReactNode {
  const t = useTranslations('editEntries');
  const id = useId();
  return (
    <div
      role="alert"
      aria-labelledby={id}
      tabIndex={0}
      className={`flex max-h-32 shrink-0 flex-col gap-2 overflow-y-auto border-t border-danger px-4 py-3 wide:px-6 ${DANGER_TEXT}`}
    >
      <p id={id}>{t(notice.length === 0 ? 'failed' : 'nothingChanged')}</p>
      {notice.map((group) => (
        <div key={group.kind === 'inactive' ? `inactive ${group.account}` : group.kind}>
          <p>
            {group.kind !== 'inactive'
              ? t(`refusals.${group.kind}`)
              : group.day === undefined
                ? t('refusals.inactive', { account: group.account })
                : t('refusals.inactiveOnNewDay', { account: group.account, day: group.day })}
          </p>
          <ul className="list-disc pl-5">
            {group.names.map((name, index) => (
              <li key={`${String(index)} ${name}`}>{name}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function EditSelectedEntries({ entries, accounts, action, onEdited, onGone }: EditSelectedEntriesProps): ReactNode {
  const t = useTranslations();
  const titleId = useId();
  const [input, setInput] = useState<ChangeInput>({});
  const [unusableDay, setUnusableDay] = useState(false);
  const [notice, setNotice] = useState<Notice>();
  const [, startTransition] = useTransition();
  const [pending, setPending] = useState(false);
  const listReadAgain = useListReadAgain();
  const dialog = useModalDialog({ closesWhenWide: false });
  const guard = useChangeGuard(dialog, pending, readChange);
  const { changed } = guard;
  const unsaved = useMemo(
    () => (dialog.open ? { kind: 'editedEntry' as const, dirty: changed } : undefined),
    [dialog.open, changed],
  );
  useUnsavedInput(unsaved);

  const change = changeOf(input, unusableDay);
  const changing = entries.filter((entry) => {
    const edit = editedDraft(entry, change);
    return !edit.ok || edit.value !== undefined;
  }).length;
  const savable = changing > 0 && !PARTS.some((part) => tooLong(part, change)) && !pending;
  const count = entries.length;

  const open = (opener: HTMLElement): void => {
    setInput({});
    setUnusableDay(false);
    setNotice(undefined);
    dialog.show(opener);
  };

  const save = (form: HTMLFormElement): void => {
    if (!savable || !form.reportValidity()) return;
    setNotice(undefined);
    const readAgain = listReadAgain();
    setPending(true);
    startTransition(async () => {
      const result = await action(
        entries.map((entry) => entry.id),
        change,
      ).catch((): EntriesEdit => ({ outcome: 'rejected', code: 'DEPENDENCY_UNAVAILABLE' }));
      if (result.outcome === 'edited') {
        void readAgain.then(() => {
          setPending(false);
          dialog.close();
          onEdited(result.changed);
        });
        return;
      }
      const refused = result.outcome === 'refused' ? result.refused : [];
      const gone = goneIds(refused);
      const announcement = t('editEntries.gone', { entries: namesOf(entries, gone) });
      if (gone.size === entries.length) {
        setPending(false);
        dialog.close();
      } else {
        const groups = refusalGroups(entries, refused, change.entryDate);
        startTransition(() => {
          setPending(false);
          setNotice(groups);
        });
      }
      if (gone.size > 0) onGone(gone, announcement);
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
            data-change={JSON.stringify(inputHeld(input, unusableDay))}
            onSubmit={(event) => {
              event.preventDefault();
              save(event.currentTarget);
            }}
            className="flex h-full flex-col wide:h-auto wide:max-h-[calc(100dvh-4rem)]"
          >
            <SheetBar titleId={titleId} title={t('editEntries.title', { count })}>
              <CloseButton label={t('editEntries.close')} onClose={guard.requestClose} disabled={pending} />
            </SheetBar>
            <div className="min-h-0 grow overflow-y-auto">
              <fieldset disabled={pending} className="m-0 min-w-0 border-0 p-0">
                <ul>
                  <DayRow
                    entries={entries}
                    day={input.entryDate}
                    onDay={(entryDate) => {
                      setInput((current) => ({ ...current, entryDate }));
                    }}
                    onUnusable={setUnusableDay}
                  />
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
                  <AccountRow
                    entries={entries}
                    accounts={accounts}
                    input={input.accountReplacement}
                    onInput={(next) => {
                      setInput((current) => ({ ...current, accountReplacement: next(current.accountReplacement) }));
                    }}
                  />
                </ul>
              </fieldset>
            </div>
            {notice === undefined ? null : <Refusal notice={notice} />}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3 wide:px-6">
              <p role="status" className={typeClasses['body-sm']}>
                {t('editEntries.count', { changing, selected: count })}
              </p>
              <div className="flex shrink-0 gap-3">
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

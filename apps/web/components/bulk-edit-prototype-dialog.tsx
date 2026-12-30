'use client';

import { accountsIn, type AccountOutput, type ChartOutput, type PostedEntry } from '@repo/contracts';
import { ChevronIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useCallback, useId, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import {
  accountsNamedBy,
  changedBy,
  entryName,
  invalidAfter,
  NO_CHANGE,
  nowIn,
  UNCHANGED_TEXT,
  type BulkChange,
  type GoneIds,
  type InvalidEntry,
  type NamedAccount,
  type Refusal,
  type TextChange,
} from './bulk-edit-prototype';
import { PrototypeSwitcher, useVariant, type SimulatedOutcome } from './bulk-edit-prototype-switcher';
import { nameContains } from './chart-tree';
import { CloseButton } from './close-button';
import { Combobox } from './combobox';
import { BUTTON, CONTROL, DATE_CONTROL, FIELD, FIELD_LABEL, PRIMARY_BUTTON } from './control-classes';
import { DayInput } from './day-input';
import { DiscardChanges } from './discard-changes';
import { SheetBar } from './sheet';
import { LINK, MUTED_TEXT } from './text-classes';
import { TypeTile } from './type-band';
import { useChangeGuard } from './use-change-guard';
import { useModalDialog, type OpenableDialog } from './use-modal-dialog';

const plural = (count: number, noun: string, many = `${noun}s`): string => `${String(count)} ${count === 1 ? noun : many}`;

type FieldsProps = {
  readonly entries: readonly PostedEntry[];
  readonly accounts: readonly AccountOutput[];
  readonly named: readonly NamedAccount[];
  readonly change: BulkChange;
  readonly set: (part: Partial<BulkChange>) => void;
};

const TEXT_PARTS = [
  { part: 'title', label: 'Description', lower: 'description', many: 'descriptions' },
  { part: 'memo', label: 'Memo', lower: 'memo', many: 'memos' },
] as const;

type TextPart = (typeof TEXT_PARTS)[number];

type RowProps = {
  readonly label: string;
  readonly now: string;
  readonly action: string;
  readonly undo: string;
  readonly open: boolean;
  readonly onOpen: () => void;
  readonly onUndo: () => void;
  readonly children: ReactNode;
};

function Row({ label, now, action, undo, open, onOpen, onUndo, children }: RowProps): ReactNode {
  const id = useId();
  if (!open) {
    return (
      <li className="border-b border-border last:border-b-0">
        <button type="button" aria-label={action} aria-describedby={id} onClick={onOpen} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-hover wide:px-6">
          <span className={`w-24 shrink-0 font-medium ${typeClasses['body-sm']}`}>{label}</span>
          <span id={id} className={`min-w-0 flex-1 ${MUTED_TEXT}`}>
            <span className="block">Unchanged</span>
            <span className="block truncate opacity-80">{now}</span>
          </span>
          <span className="shrink-0 text-text-muted">
            <ChevronIcon />
          </span>
        </button>
      </li>
    );
  }
  return (
    <li className="border-b border-border border-l-4 border-l-accent bg-surface-selected last:border-b-0">
      <div role="group" aria-labelledby={id} className="flex flex-col gap-2 py-3 pr-4 pl-3 wide:pr-6 wide:pl-5">
        <div className="flex items-baseline justify-between gap-3">
          <span id={id} className={`font-semibold ${typeClasses['body-sm']}`}>{label}</span>
          <button type="button" aria-label={undo} onClick={onUndo} className={`${LINK} ${typeClasses['body-sm']}`}>
            Leave unchanged
          </button>
        </div>
        {children}
      </div>
    </li>
  );
}

function RowText({ text, value, onChange }: { readonly text: TextPart; readonly value: TextChange; readonly onChange: (value: TextChange) => void }): ReactNode {
  const name = useId();
  const clears = value.mode === 'clear';
  return (
    <div role="radiogroup" aria-label={`Change ${text.lower}`} className={`flex flex-col gap-2 ${typeClasses['body-sm']}`}>
      <div className="flex items-center gap-2">
        <input
          type="radio"
          name={name}
          aria-label={`Set ${text.lower}`}
          checked={!clears}
          onChange={() => { onChange({ ...value, mode: 'set' }); }}
          className="size-4 shrink-0 accent-accent-text"
        />
        <input
          type="text"
          autoFocus
          aria-label={text.label}
          placeholder={`New ${text.lower} for all`}
          value={value.text}
          onFocus={() => { if (clears) onChange({ ...value, mode: 'set' }); }}
          onChange={(event) => { onChange({ mode: 'set', text: event.target.value }); }}
          className={`${CONTROL} min-w-0 flex-1 ${clears ? 'opacity-50' : ''}`}
        />
      </div>
      <label className="flex min-h-8 items-center gap-2">
        <input
          type="radio"
          name={name}
          checked={clears}
          onChange={() => { onChange({ ...value, mode: 'clear' }); }}
          className="size-4 shrink-0 accent-accent-text"
        />
        Clear {text.lower}
      </label>
    </div>
  );
}

const PICK = 'relative flex min-h-9 cursor-pointer items-center gap-2 rounded-control border border-border bg-surface px-2 py-1 has-checked:border-accent-text has-checked:bg-surface-chosen has-checked:font-medium has-focus-visible:outline-2 has-focus-visible:outline-focus';

function RowAccounts({ accounts, named, change, set }: FieldsProps): ReactNode {
  const [query, setQuery] = useState('');
  const group = useId();
  const offered = accounts.filter((account) => account.id !== change.from);
  const shown = offered.filter(nameContains(query));
  const chosen = accounts.find((account) => account.id === change.to);
  return (
    <div className={`flex flex-col gap-3 ${typeClasses['body-sm']}`}>
      <div role="radiogroup" aria-label="Account to replace" className="flex flex-col gap-1">
        <span className={FIELD_LABEL}>Replace</span>
        <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto p-0.5">
          {named.map(({ account, entries }) => (
            <label key={account.id} className={PICK}>
              <input
                type="radio"
                name={`${group}-from`}
                className="sr-only"
                aria-label={`${account.name}, ${plural(entries, 'entry', 'entries')}`}
                checked={change.from === account.id}
                onChange={() => { set({ from: account.id, to: change.to === account.id ? '' : change.to }); }}
              />
              <TypeTile accountType={account.accountType} />
              <span>{account.name}</span>
              <span className="text-text-muted">{entries}</span>
            </label>
          ))}
        </div>
      </div>
      {change.from === '' ? null : (
        <div role="radiogroup" aria-label="Replacement account" className="flex flex-col gap-1">
          <span className={FIELD_LABEL}>
            With{chosen === undefined ? '' : ': '}
            <span className="font-semibold text-text">{chosen?.name}</span>
          </span>
          <input
            type="search"
            aria-label="Find an account"
            placeholder="Find an account"
            value={query}
            onChange={(event) => { setQuery(event.target.value); }}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
            className={CONTROL}
          />
          <div className="flex max-h-52 flex-col gap-1 overflow-y-auto p-0.5">
            {shown.map((account) => (
              <label key={account.id} className={PICK}>
                <input
                  type="radio"
                  name={`${group}-to`}
                  className="sr-only"
                  checked={change.to === account.id}
                  onChange={() => { set({ to: account.id }); }}
                />
                <TypeTile accountType={account.accountType} />
                {account.name}
              </label>
            ))}
            {shown.length === 0 ? <p className="text-text-muted">No account matches</p> : null}
          </div>
        </div>
      )}
    </div>
  );
}

type PartName = 'day' | 'title' | 'memo' | 'account';

const openedBy = (change: BulkChange): ReadonlySet<PartName> => {
  const parts: PartName[] = [];
  if (change.day !== '' || change.dayUnusable) parts.push('day');
  if (change.title.mode !== 'keep') parts.push('title');
  if (change.memo.mode !== 'keep') parts.push('memo');
  if (change.from !== '') parts.push('account');
  return new Set(parts);
};

export function VariantA(props: FieldsProps): ReactNode {
  const { entries, named, change, set } = props;
  const [open, setOpen] = useState(() => openedBy(change));
  const toggle = (part: PartName, reset?: Partial<BulkChange>): void => {
    const next = new Set(open);
    if (!next.delete(part)) next.add(part);
    setOpen(next);
    if (reset !== undefined) set(reset);
  };
  return (
    <ul>
      <Row
        label="Date"
        now={nowIn(entries, (entry) => entry.entryDate, 'dates')}
        action="Change date"
        undo="Leave date unchanged"
        open={open.has('day')}
        onOpen={() => { toggle('day'); }}
        onUndo={() => { toggle('day', { day: '', dayUnusable: false }); }}
      >
        <label htmlFor="bulk-edit-day" className="sr-only">Date</label>
        <DayInput
          id="bulk-edit-day"
          name="day"
          day={change.day}
          onDay={(day) => { set({ day }); }}
          onUnusable={(dayUnusable) => { set({ dayUnusable }); }}
          className={DATE_CONTROL}
          rootClassName="w-44"
        />
      </Row>
      {TEXT_PARTS.map((text) => (
        <Row
          key={text.part}
          label={text.label}
          now={nowIn(entries, (entry) => entry[text.part], text.many)}
          action={`Change ${text.lower}`}
          undo={`Leave ${text.lower} unchanged`}
          open={open.has(text.part)}
          onOpen={() => { toggle(text.part, { [text.part]: { mode: 'set', text: '' } }); }}
          onUndo={() => { toggle(text.part, { [text.part]: UNCHANGED_TEXT }); }}
        >
          <RowText text={text} value={change[text.part]} onChange={(value) => { set({ [text.part]: value }); }} />
        </Row>
      ))}
      <Row
        label="Account"
        now={`${plural(named.length, 'account')} in these entries`}
        action="Replace an account"
        undo="Leave accounts unchanged"
        open={open.has('account')}
        onOpen={() => { toggle('account'); }}
        onUndo={() => { toggle('account', { from: '', to: '' }); }}
      >
        <RowAccounts {...props} />
      </Row>
    </ul>
  );
}

function FormText({ text, value, onChange }: { readonly text: TextPart; readonly value: TextChange; readonly onChange: (value: TextChange) => void }): ReactNode {
  const id = useId();
  const clears = value.mode === 'clear';
  return (
    <div className={FIELD}>
      <label htmlFor={id} className={FIELD_LABEL}>{text.label}</label>
      <input
        id={id}
        type="text"
        disabled={clears}
        placeholder={clears ? 'Cleared' : 'Unchanged'}
        value={clears ? '' : value.text}
        onChange={(event) => { onChange({ mode: event.target.value === '' ? 'keep' : 'set', text: event.target.value }); }}
        className={CONTROL}
      />
      <label className="flex min-h-8 items-center gap-2 self-start">
        <input
          type="checkbox"
          checked={clears}
          onChange={(event) => {
            onChange({ ...value, mode: event.target.checked ? 'clear' : value.text === '' ? 'keep' : 'set' });
          }}
          className="size-4 accent-accent-text"
        />
        Clear {text.lower}
      </label>
    </div>
  );
}

function ReplacementCombobox({ accounts, change, set }: Pick<FieldsProps, 'accounts' | 'change' | 'set'>): ReactNode {
  const id = useId();
  const chosen = accounts.find((account) => account.id === change.to);
  const [text, setText] = useState(chosen?.name ?? '');
  const shown = chosen !== undefined && text === chosen.name;
  return (
    <div className={`${FIELD} relative`}>
      <label id={`${id}-label`} htmlFor={id} className={FIELD_LABEL}>With</label>
      <div className="relative flex flex-col">
        {shown ? (
          <span className="pointer-events-none absolute inset-y-0 left-2 flex items-center">
            <TypeTile accountType={chosen.accountType} />
          </span>
        ) : null}
        <Combobox
          id={id}
          labelId={`${id}-label`}
          value={text}
          offered={accounts.filter((account) => account.id !== change.from).filter(nameContains(shown ? '' : text))}
          keyOf={(account) => account.id}
          renderOption={(account) => (
            <span className="flex items-center gap-2">
              <TypeTile accountType={account.accountType} />
              {account.name}
            </span>
          )}
          placeholder="Choose an account"
          emptyMessage="No account matches"
          className={shown ? 'pl-9' : ''}
          onType={(typed) => {
            setText(typed);
            if (typed === '') set({ to: '' });
          }}
          onChoose={(account) => {
            setText(account.name);
            set({ to: account.id });
          }}
          onOpen={(input) => { input.select(); }}
          onLeave={() => { setText(text === '' ? '' : (chosen?.name ?? '')); }}
        />
      </div>
    </div>
  );
}

export function VariantB({ accounts, named, change, set }: FieldsProps): ReactNode {
  const from = useId();
  return (
    <div className="grid gap-x-8 gap-y-4 p-4 wide:min-h-104 wide:grid-cols-2 wide:p-6">
      <div className="flex flex-col gap-3">
        <div className={FIELD}>
          <label htmlFor="bulk-edit-day" className={FIELD_LABEL}>Date</label>
          <DayInput
            id="bulk-edit-day"
            name="day"
            day={change.day}
            onDay={(day) => { set({ day }); }}
            onUnusable={(dayUnusable) => { set({ dayUnusable }); }}
            className={DATE_CONTROL}
          />
          <span className="text-text-muted">Leave empty to keep each entry’s date.</span>
        </div>
        {TEXT_PARTS.map((text) => (
          <FormText key={text.part} text={text} value={change[text.part]} onChange={(value) => { set({ [text.part]: value }); }} />
        ))}
      </div>
      <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 border-t border-border p-0 pt-4 wide:border-t-0 wide:border-l wide:pt-0 wide:pl-8">
        <legend className={`float-left mb-1 w-full p-0 font-semibold ${typeClasses['body-sm']}`}>Replace an account</legend>
        <div className={FIELD}>
          <label htmlFor={from} className={FIELD_LABEL}>Replace</label>
          <select
            id={from}
            value={change.from}
            onChange={(event) => {
              const account = event.target.value;
              set({ from: account, to: change.to === account ? '' : change.to });
            }}
            className={CONTROL}
          >
            <option value="">None</option>
            {named.map(({ account, entries }) => (
              <option key={account.id} value={account.id}>
                {account.name} ({plural(entries, 'entry', 'entries')})
              </option>
            ))}
          </select>
        </div>
        <ReplacementCombobox key={change.to === '' ? 'none' : 'chosen'} accounts={accounts} change={change} set={set} />
        <p className={MUTED_TEXT}>Amounts and sides stay as they are.</p>
      </fieldset>
    </div>
  );
}

const byReason = (invalid: readonly InvalidEntry[]): readonly (readonly [string, readonly PostedEntry[]])[] => {
  const groups = new Map<string, PostedEntry[]>();
  for (const { entry, reason } of invalid) groups.set(reason, [...(groups.get(reason) ?? []), entry]);
  return [...groups];
};

function RefusalNotice({ refusal, grouped }: { readonly refusal: Refusal; readonly grouped: boolean }): ReactNode {
  const frame = `shrink-0 border-danger bg-surface px-4 py-3 text-danger wide:px-6 ${grouped ? 'border-t' : 'border-b'} ${typeClasses['body-sm']}`;
  if (refusal.kind !== 'refused') {
    return (
      <div role="alert" className={frame}>
        {refusal.kind === 'failed' ? 'The edit failed. Nothing was changed, and your input and selection are kept.' : refusal.message}
      </div>
    );
  }
  const { invalid, gone } = refusal;
  const names = (list: readonly PostedEntry[]): ReactNode => (
    <ul className="list-disc pl-5 text-text">
      {list.map((entry) => (
        <li key={entry.id}>{entryName(entry)}</li>
      ))}
    </ul>
  );
  return (
    <div role="alert" className={`${frame} max-h-48 overflow-y-auto`}>
      <p className="font-semibold">Nothing was changed.</p>
      {grouped
        ? byReason(invalid).map(([reason, list]) => (
            <div key={reason} className="mt-1">
              <p>{reason} ({plural(list.length, 'entry', 'entries')}):</p>
              {names(list)}
            </div>
          ))
        : (
            <ul className="mt-1 flex flex-col gap-1">
              {invalid.map(({ entry, reason }) => (
                <li key={`${entry.id}-${reason}`}>
                  <span className="text-text">{entryName(entry)}</span>: {reason}
                </li>
              ))}
            </ul>
          )}
      {gone.length === 0 ? null : (
        <div className="mt-1">
          <p>Already changed, deleted or gone, and no longer selected:</p>
          {names(gone)}
        </div>
      )}
    </div>
  );
}

export type BulkEditPrototypeProps = {
  readonly entries: readonly PostedEntry[];
  readonly chart: ChartOutput;
  readonly ref: Ref<OpenableDialog>;
  readonly onSaved: (changed: number) => void;
  readonly onGone: (gone: GoneIds) => void;
};

const TOO_LONG = [
  { part: 'title', limit: 40, message: 'Nothing was changed. The Description can be at most 40 characters.' },
  { part: 'memo', limit: 200, message: 'Nothing was changed. The Memo can be at most 200 characters.' },
] as const;

export function BulkEditPrototype({ entries, chart, ref, onSaved, onGone }: BulkEditPrototypeProps): ReactNode {
  const variant = useVariant();
  const titleId = useId();
  const [change, setChange] = useState(NO_CHANGE);
  const [refusal, setRefusal] = useState<Refusal>();
  const [outcome, setOutcome] = useState<SimulatedOutcome>('checks');
  const [last, setLast] = useState('Nothing saved yet. Saving writes nothing.');
  const input = useRef(NO_CHANGE);
  const readInput = useCallback((): unknown => {
    const { title, memo, ...rest } = input.current;
    const given = (text: TextChange): TextChange => (text.mode === 'set' && text.text === '' ? UNCHANGED_TEXT : text);
    return { ...rest, title: given(title), memo: given(memo) };
  }, []);
  const dialog = useModalDialog({ closesWhenWide: false });
  const guard = useChangeGuard(dialog, false, readInput);

  const replace = (next: BulkChange): void => {
    input.current = next;
    setChange(next);
  };
  const set = (part: Partial<BulkChange>): void => {
    replace({ ...input.current, ...part });
  };

  useImperativeHandle(ref, () => ({
    open: (opener) => {
      replace(NO_CHANGE);
      setRefusal(undefined);
      dialog.show(opener);
    },
  }));

  const accounts = accountsIn(chart);
  const named = accountsNamedBy(entries, accounts);
  const changed = changedBy(entries, change).length;
  const savable = changed > 0 && !change.dayUnusable;

  const save = (): void => {
    if (!savable) return;
    const simulated = outcome;
    setOutcome('checks');
    if (simulated === 'failed') {
      setRefusal({ kind: 'failed' });
      setLast('Last save: failed.');
      return;
    }
    const long = TOO_LONG.find(({ part, limit }) => change[part].mode === 'set' && Array.from(change[part].text.trim()).length > limit);
    if (long !== undefined) {
      setRefusal({ kind: 'tooLong', message: long.message });
      return;
    }
    const gone = simulated === 'gone' ? entries.slice(0, 1) : [];
    const invalid = invalidAfter(entries.filter((entry) => !gone.includes(entry)), change, accounts);
    if (gone.length > 0 || invalid.length > 0) {
      setRefusal({ kind: 'refused', invalid, gone });
      setLast(`Last save: refused. ${String(invalid.length)} invalid, ${String(gone.length)} gone.`);
      if (gone.length === entries.length) dialog.close();
      if (gone.length > 0) onGone(new Set(gone.map((entry) => entry.id)));
      return;
    }
    setLast(`Last save: ${plural(changed, 'entry', 'entries')} would have changed. Nothing was written.`);
    dialog.close();
    onSaved(changed);
  };

  const switcher = (inDialog: boolean): ReactNode => (
    <PrototypeSwitcher
      current={variant}
      outcome={outcome}
      onOutcome={setOutcome}
      state={last}
      inDialog={inDialog}
      listens={inDialog === dialog.open}
    />
  );
  const fields = { entries, accounts, named, change, set };
  const notice = refusal === undefined ? null : <RefusalNotice refusal={refusal} grouped={variant === 'A'} />;
  const width = variant === 'A' ? 'wide:w-lg' : 'wide:w-3xl';

  return (
    <>
      {dialog.open ? null : switcher(false)}
      <dialog
        {...guard.dialogProps}
        tabIndex={-1}
        aria-labelledby={titleId}
        className={`m-0 h-full max-h-none w-full max-w-none border-0 bg-surface p-0 text-text outline-none backdrop:bg-ground-dark/60 wide:m-auto wide:h-fit wide:max-h-[calc(100dvh-4rem)] wide:rounded-panel wide:border wide:border-border ${width}`}
      >
        {dialog.open ? (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
            className="flex h-full flex-col wide:h-auto wide:max-h-[calc(100dvh-4rem)]"
          >
            {switcher(true)}
            <SheetBar titleId={titleId} title={`Edit ${plural(entries.length, 'entry', 'entries')}`}>
              <CloseButton label="Close" onClose={guard.requestClose} />
            </SheetBar>
            {variant === 'B' ? notice : null}
            <div className="relative min-h-0 grow overflow-y-auto">
              {variant === 'A' ? <VariantA {...fields} /> : <VariantB {...fields} />}
            </div>
            {variant === 'A' ? notice : null}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3 wide:px-6">
              <p role="status" className={typeClasses['body-sm']}>
                {changed === 0 ? 'No entries will change' : `${String(changed)} of ${plural(entries.length, 'entry', 'entries')} will change`}
              </p>
              <div className="flex gap-3">
                <button type="button" onClick={guard.requestClose} className={`${BUTTON} max-wide:hidden`}>
                  Cancel
                </button>
                <button type="submit" disabled={!savable} className={PRIMARY_BUTTON}>
                  Save
                </button>
              </div>
            </div>
          </form>
        ) : null}
      </dialog>
      <DiscardChanges
        dialog={guard.discard}
        body="Your changes to these entries have not been saved. If you continue, they will be lost."
        onDiscard={guard.discardChanges}
      />
    </>
  );
}

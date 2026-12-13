'use client';

import { accountsIn, type AccountType, type ChartOutput, type Money, type PostedEntry } from '@repo/contracts';
import { ChevronIcon, TrashIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useRef, useState, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { BUTTON, CONFIRMATION_DIALOG, CONFIRMATION_PANEL, DANGER_BUTTON, DANGER_OUTLINE_BUTTON } from './control-classes';
import { PrototypeSwitcher } from './prototype-switcher';
import { TypeTile } from './type-band';

// PROTOTYPE (#1359): throwaway. Three layouts of selection mode and the selection sheet on /entries?variant=A|B|C.

export type SelectVariant = 'B1' | 'B2' | 'B3';

export const SELECT_VARIANTS = [
  { key: 'B1', name: 'Select in a panel toolbar' },
  { key: 'B2', name: 'Select as a row action, long-press on touch' },
  { key: 'B3', name: 'Select beside the page heading' },
] as const;

export const variantOf = (raw: string | null): SelectVariant => (raw === 'B2' || raw === 'B3' ? raw : 'B1');

const GROWS_ON_DEBIT: ReadonlySet<AccountType> = new Set<AccountType>(['asset', 'expense']);

export type AccountNet = {
  readonly id: string;
  readonly name: string;
  readonly accountType: AccountType;
  readonly net: number;
};

export type SelectionSummary = {
  readonly count: number;
  readonly total: number;
  readonly accounts: readonly AccountNet[];
};

export function summarize(chart: ChartOutput, selected: readonly PostedEntry[]): SelectionSummary {
  const nets = new Map<string, number>();
  for (const entry of selected) {
    for (const line of entry.lines) {
      const account = accountsIn(chart).find((a) => a.id === line.account);
      if (account === undefined) continue;
      const grows = (line.side === 'debit') === GROWS_ON_DEBIT.has(account.accountType);
      nets.set(line.account, (nets.get(line.account) ?? 0) + (grows ? line.amount : -line.amount));
    }
  }
  return {
    count: selected.length,
    total: selected.reduce((sum, entry) => sum + entry.total, 0),
    accounts: accountsIn(chart)
      .filter((a) => nets.has(a.id))
      .map((a) => ({ id: a.id, name: a.name, accountType: a.accountType, net: nets.get(a.id) ?? 0 })),
  };
}

const money = (n: number): string => (n < 0 ? `−${formatAmount(-n as Money)}` : formatAmount(n as Money));

const TYPE_LABEL: Readonly<Record<AccountType, string>> = {
  asset: 'Assets',
  liability: 'Liabilities',
  equity: 'Equity',
  revenue: 'Revenue',
  expense: 'Expenses',
};

export type SheetProps = {
  readonly summary: SelectionSummary;
  readonly loaded: number;
  readonly selectAll: () => void;
  readonly clear: () => void;
  readonly done: () => void;
  readonly askDelete: () => void;
};

function AccountRows({ accounts, grouped, onDark }: { readonly accounts: readonly AccountNet[]; readonly grouped: boolean; readonly onDark?: boolean }): ReactNode {
  const types = [...new Set(accounts.map((a) => a.accountType))];
  const muted = onDark ? 'text-text-muted-on-dark' : 'text-text-muted';
  const rows = (list: readonly AccountNet[]): ReactNode => (
    <ul>
      {list.map((a) => (
        <li key={a.id} className="flex items-baseline justify-between gap-3 py-1">
          <span className="flex min-w-0 items-center gap-x-2">
            <TypeTile accountType={a.accountType} />
            <span className="sr-only">{TYPE_LABEL[a.accountType]}: </span>
            <span className="min-w-0 wrap-anywhere">{a.name}</span>
          </span>
          <span className={`${typeClasses.figure} ${a.net === 0 ? muted : ''}`}>{money(a.net)}</span>
        </li>
      ))}
    </ul>
  );
  if (!grouped) return rows(accounts);
  return (
    <div className="flex flex-col gap-2">
      {types.map((type) => (
        <section key={type} aria-label={TYPE_LABEL[type]}>
          <h3 className={`${typeClasses.label} ${muted}`}>{TYPE_LABEL[type]}</h3>
          {rows(accounts.filter((a) => a.accountType === type))}
        </section>
      ))}
    </div>
  );
}

function Live({ summary }: { readonly summary: SelectionSummary }): ReactNode {
  return (
    <p className="sr-only" aria-live="polite">
      {summary.count} selected
    </p>
  );
}

export function SheetA({ summary, loaded, selectAll, clear, done, askDelete }: SheetProps): ReactNode {
  const [open, setOpen] = useState(false);
  const none = summary.count === 0;
  return (
    <section aria-label="Selection" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface shadow-[0_-4px_16px_rgb(0_0_0/0.08)]">
      <Live summary={summary} />
      {open && !none ? (
        <div className="max-h-[45vh] overflow-y-auto border-b border-border px-4 py-3 wide:px-14">
          <AccountRows accounts={summary.accounts} grouped />
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 wide:px-14">
        <button
          type="button"
          aria-expanded={open}
          aria-label="Accounts in the selection"
          disabled={none}
          onClick={() => { setOpen(!open); }}
          className="inline-flex size-8 items-center justify-center rounded-control text-text-muted hover:text-text disabled:opacity-40"
        >
          <span className={`flex ${open ? 'rotate-90' : '-rotate-90'}`}>
            <ChevronIcon />
          </span>
        </button>
        <p className={`${typeClasses['body-sm']} flex items-baseline gap-3`}>
          <span>{summary.count} selected</span>
          {none ? null : <span className={`${typeClasses.figure} font-semibold`}>{money(summary.total)}</span>}
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          <button type="button" onClick={selectAll} className={BUTTON}>Select all {loaded}</button>
          <button type="button" onClick={clear} disabled={none} className={BUTTON}>Clear</button>
          <button type="button" onClick={askDelete} disabled={none} className={DANGER_OUTLINE_BUTTON}>Delete</button>
          <button type="button" onClick={done} className={BUTTON}>Done</button>
        </div>
      </div>
    </section>
  );
}

export function SheetB({ summary, loaded, selectAll, clear, done, askDelete }: SheetProps): ReactNode {
  const [open, setOpen] = useState(false);
  const none = summary.count === 0;
  return (
    <section
      aria-label="Selection"
      className="fixed inset-x-3 bottom-3 z-40 flex max-h-[70vh] flex-col rounded-panel bg-ground-dark text-text-on-dark shadow-xl wide:inset-x-auto wide:right-6 wide:bottom-6 wide:w-88"
    >
      <Live summary={summary} />
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div>
          <p className={`${typeClasses['body-sm']} text-text-muted-on-dark`}>{summary.count} selected</p>
          <p className={`${typeClasses.h2} ${typeClasses.figure}`}>{none ? '—' : money(summary.total)}</p>
        </div>
        <button type="button" onClick={done} className="rounded-control px-2 py-1 text-text-muted-on-dark hover:text-text-on-dark">
          Done
        </button>
      </div>
      <button
        type="button"
        aria-expanded={open}
        disabled={none}
        onClick={() => { setOpen(!open); }}
        className={`mx-4 mt-2 flex items-center justify-between border-t border-text-muted-on-dark/30 py-2 ${typeClasses['body-sm']} disabled:opacity-40`}
      >
        <span>{summary.accounts.length} accounts</span>
        <span className={`flex ${open ? '-rotate-90' : 'rotate-90'}`}>
          <ChevronIcon />
        </span>
      </button>
      {open && !none ? (
        <div className={`min-h-0 overflow-y-auto px-4 pb-2 ${typeClasses['body-sm']}`}>
          <AccountRows accounts={summary.accounts} grouped={false} onDark />
        </div>
      ) : null}
      <div className={`flex items-center gap-1 border-t border-text-muted-on-dark/30 px-2 py-2 ${typeClasses['body-sm']}`}>
        <button type="button" onClick={selectAll} className="rounded-control px-3 py-2 text-text-muted-on-dark hover:bg-text-muted-on-dark/10 hover:text-text-on-dark">
          Select all {loaded}
        </button>
        <button type="button" onClick={clear} disabled={none} className="rounded-control px-3 py-2 text-text-muted-on-dark hover:bg-text-muted-on-dark/10 hover:text-text-on-dark disabled:opacity-40">
          Clear
        </button>
        <div role="group" aria-label="Actions" className="ml-auto flex items-center gap-1 border-l border-text-muted-on-dark/30 pl-2">
          <button
            type="button"
            onClick={askDelete}
            disabled={none}
            aria-label={`Delete ${String(summary.count)} selected entries`}
            title="Delete"
            className="inline-flex size-10 items-center justify-center rounded-control bg-text-muted-on-dark/8 text-[#ff8a80] hover:bg-[#ff8a80]/20 disabled:opacity-40"
          >
            <TrashIcon />
          </button>
        </div>
      </div>
    </section>
  );
}

export function SheetC({ summary, loaded, selectAll, clear, done, askDelete }: SheetProps): ReactNode {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'total' | 'accounts'>('accounts');
  const none = summary.count === 0;
  return (
    <section aria-label="Selection" className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-w-3xl flex-col rounded-t-panel border border-b-0 border-border bg-surface shadow-[0_-6px_24px_rgb(0_0_0/0.12)]">
      <Live summary={summary} />
      <button
        type="button"
        aria-expanded={open}
        aria-label="Expand the selection sheet"
        onClick={() => { setOpen(!open); }}
        className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-border-control"
      />
      <div className="flex items-center justify-between gap-3 px-4 pt-2">
        <p className={typeClasses['body-sm']}>
          <span className="font-semibold">{summary.count}</span> of {loaded} selected
        </p>
        <button type="button" onClick={done} className={BUTTON}>Done</button>
      </div>
      {open ? (
        <div className="px-4 pt-3">
          <div role="tablist" className={`flex gap-4 border-b border-border ${typeClasses['body-sm']}`}>
            {(['total', 'accounts'] as const).map((key) => (
              <button
                key={key}
                role="tab"
                type="button"
                aria-selected={tab === key}
                onClick={() => { setTab(key); }}
                className={`-mb-px border-b-2 pb-2 ${tab === key ? 'border-accent font-semibold' : 'border-transparent text-text-muted'}`}
              >
                {key === 'total' ? 'Total' : `Accounts (${summary.accounts.length})`}
              </button>
            ))}
          </div>
          <div role="tabpanel" className={`h-[35vh] overflow-y-auto py-3 ${typeClasses['body-sm']}`}>
            {none ? (
              <p className="text-text-muted">Nothing selected.</p>
            ) : tab === 'total' ? (
              <dl className="flex flex-col gap-2">
                <div className="flex justify-between"><dt>Entries</dt><dd>{summary.count}</dd></div>
                <div className="flex justify-between"><dt>Selection total</dt><dd className={`${typeClasses.figure} font-semibold`}>{money(summary.total)}</dd></div>
              </dl>
            ) : (
              <AccountRows accounts={summary.accounts} grouped />
            )}
          </div>
        </div>
      ) : (
        <p className={`px-4 pt-1 ${typeClasses['body-sm']} text-text-muted`}>
          {none ? 'Tap entries to select them' : <>Total <span className={`${typeClasses.figure} font-semibold text-text`}>{money(summary.total)}</span></>}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2 border-t border-border p-3 mt-3">
        <button type="button" onClick={selectAll} className={BUTTON}>Select all</button>
        <button type="button" onClick={clear} disabled={none} className={BUTTON}>Clear</button>
        <button type="button" onClick={askDelete} disabled={none} className={DANGER_BUTTON}>Delete</button>
      </div>
    </section>
  );
}


export function useSelection(): {
  readonly selecting: boolean;
  readonly selected: ReadonlySet<string>;
  readonly start: () => void;
  readonly done: () => void;
  readonly toggle: (id: string) => void;
  readonly set: (ids: readonly string[]) => void;
  readonly startWith: (id: string) => void;
} {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const swallow = useRef(0);
  return {
    startWith: (id) => {
      swallow.current = Date.now() + 600;
      setSelecting(true);
      setSelected(new Set([id]));
    },
    selecting,
    selected,
    start: () => { setSelecting(true); },
    done: () => { setSelecting(false); setSelected(new Set()); },
    toggle: (id) => {
      if (Date.now() < swallow.current) return;
      setSelected((current) => {
        const next = new Set(current);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    set: (ids) => { setSelected(new Set(ids)); },
  };
}

export function SelectionPrototype({
  variant,
  chart,
  loaded,
  selection,
}: {
  readonly variant: SelectVariant;
  readonly chart: ChartOutput;
  readonly loaded: readonly PostedEntry[];
  readonly selection: ReturnType<typeof useSelection>;
}): ReactNode {
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState('');
  const chosen = loaded.filter((entry) => selection.selected.has(entry.id));
  const summary = summarize(chart, chosen);
  const Sheet = SheetB;
  return (
    <>
      {selection.selecting ? (
        <>
          <div aria-hidden className="h-56" />
          <Sheet
            summary={summary}
            loaded={loaded.length}
            selectAll={() => { selection.set(loaded.map((e) => e.id)); }}
            clear={() => { selection.set([]); }}
            done={selection.done}
            askDelete={() => dialog.current?.showModal()}
          />
        </>
      ) : null}
      <dialog ref={dialog} aria-labelledby="bulk-delete-title" className={CONFIRMATION_DIALOG}>
        <div className={CONFIRMATION_PANEL}>
          <h2 id="bulk-delete-title" className={typeClasses.h2}>
            Delete {summary.count} entries?
          </h2>
          <p className={`flex justify-between border-y border-border py-2 ${typeClasses['body-sm']}`}>
            <span>Selection total</span>
            <span className={`${typeClasses.figure} font-medium`}>{money(summary.total)}</span>
          </p>
          <div className="flex justify-end gap-3">
            <button type="button" autoFocus onClick={() => dialog.current?.close()} className={BUTTON}>Cancel</button>
            <button
              type="button"
              onClick={() => {
                dialog.current?.close();
                setNote(`PROTOTYPE: would delete ${String(summary.count)} entries. Nothing was written.`);
                selection.done();
              }}
              className={DANGER_BUTTON}
            >
              Delete
            </button>
          </div>
        </div>
      </dialog>
      <p role="status" className={`${typeClasses['body-sm']} text-text-muted`}>{note}</p>
      <PrototypeSwitcher variants={SELECT_VARIANTS} current={variant} />
    </>
  );
}

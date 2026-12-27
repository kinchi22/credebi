'use client';

import { type EntryTemplateOutput, type OfferedTitle } from '@repo/contracts';
import { BoltIcon, CalendarIcon, ChevronIcon, EllipsisIcon, GripIcon, PANEL, PANEL_TITLE, PencilIcon, TrashIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ActionMenu } from './action-menu';
import { BUTTON, ROW_ICON_BUTTON } from './control-classes';
import { templateAmountText } from './entry-template-amount';
import { localDayOf } from './local-day';
import { PickerPanel, usePickerSurface } from './picker-surface';

export const PROTOTYPE_QUESTION =
  'PROTOTYPE #1434, never to be merged: where on /entries do due Occurrences and the Recurring entries that make them live? Five variants, ?variant=A|B|C|D|E. All state is in memory; adding a filled Occurrence posts nothing.';

const VARIANTS = ['A2', 'A', 'B', 'C', 'D', 'E'] as const;
export type Variant = (typeof VARIANTS)[number];
const VARIANT_NAME: Readonly<Record<Variant, string>> = {
  A2: '탭 둘, 행마다 ⋯, 내용으로 완료 판정',
  A: '버튼 하나, 탭 둘',
  B: '옆에 버튼 하나 더',
  C: '폼 위 섹션',
  D: '폼 안 칩',
  E: '거래 목록 맨 위 예정 행',
};

type Recurring = {
  readonly id: string;
  readonly template: EntryTemplateOutput;
  readonly rule: string;
  readonly paused: boolean;
};

export type Occurrence = {
  readonly id: string;
  readonly recurringId: string;
  readonly template: EntryTemplateOutput;
  readonly day: string;
  readonly late: number;
};

type State = {
  readonly today: string;
  readonly recurring: readonly Recurring[];
  readonly occurrences: readonly Occurrence[];
};

const EMPTY: State = { today: '', recurring: [], occurrences: [] };
const SAMPLES: readonly { title: string; blank?: boolean; offsets: readonly number[]; weekend?: string }[] = [
  { title: '보험료', offsets: [-32, -2] },
  { title: '월급', offsets: [-2], weekend: '주말이면 전 평일' },
  { title: '전기 수도 요금', blank: true, offsets: [0] },
  { title: '휴대폰 요금', offsets: [0], weekend: '주말이면 다음 평일' },
  { title: '동영상 구독', offsets: [3] },
  { title: '월세', offsets: [5], weekend: '주말이면 다음 평일' },
  { title: '적금 납입', offsets: [9] },
];

let state = EMPTY;
let seedTitles: readonly OfferedTitle[] = [];
let filler: ((occurrence: Occurrence) => void) | undefined;
const listeners = new Set<() => void>();
const set = (next: State): void => {
  state = next;
  listeners.forEach((listener) => {
    listener();
  });
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
const usePrototype = (): State => useSyncExternalStore(subscribe, () => state, () => EMPTY);

const shifted = (days: number): string => {
  const now = new Date();
  return localDayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() + days));
};

function seeded(due: boolean): State {
  const recurring: Recurring[] = [];
  const occurrences: Occurrence[] = [];
  const spare = seedTitles.filter((title) => !SAMPLES.some((sample) => sample.title === title.title));
  SAMPLES.forEach((sample, index) => {
    const source = seedTitles.find((title) => title.title === sample.title) ?? spare[index];
    if (source === undefined) return;
    const id = `sample-${String(index)}`;
    const template = {
      id,
      title: source.title,
      memo: '',
      lines: source.lines.map(({ account, side, amount }) => ({ account, side, amount: sample.blank === true ? null : amount })),
    } as unknown as EntryTemplateOutput;
    const first = shifted(sample.offsets.at(-1) ?? 0);
    recurring.push({
      id,
      template,
      rule: `매월 ${String(Number(first.slice(8)))}일${sample.weekend === undefined ? '' : ` · ${sample.weekend}`}`,
      paused: false,
    });
    sample.offsets
      .filter((offset) => due || offset > 0)
      .forEach((offset) => {
        occurrences.push({ id: `${id}:${String(offset)}`, recurringId: id, template, day: shifted(offset), late: -offset });
      });
  });
  occurrences.sort((a, b) => a.day.localeCompare(b.day));
  return { today: shifted(0), recurring, occurrences };
}

export function usePrototypeSeed(titles: readonly OfferedTitle[]): void {
  useEffect(() => {
    if (seedTitles.length === 0) {
      seedTitles = titles;
      set(seeded(true));
      setBook(seededBook());
    }
  }, [titles]);
}

export function usePrototypeFiller(fill: (occurrence: Occurrence) => void, active: boolean): void {
  useEffect(() => {
    if (!active) return undefined;
    filler = fill;
    return () => {
      filler = undefined;
    };
  });
}

export const settle = (occurrence: Occurrence): void => {
  set({ ...state, occurrences: state.occurrences.filter((each) => each.id !== occurrence.id) });
};
const fill = (occurrence: Occurrence): void => {
  filler?.(occurrence);
};

export function useVariant(): Variant {
  const asked = useSearchParams().get('variant');
  return VARIANTS.find((each) => each === asked) ?? 'A2';
}

export const shortDay = (day: string): string => `${String(Number(day.slice(5, 7)))}월 ${String(Number(day.slice(8)))}일`;
const lateness = ({ late }: Occurrence): string => (late > 0 ? `${String(late)}일 지남` : late === 0 ? '오늘' : `${String(-late)}일 뒤`);
const isDue = (occurrence: Occurrence): boolean => occurrence.late >= 0;

function useLists(): { readonly due: readonly Occurrence[]; readonly upcoming: readonly Occurrence[]; readonly recurring: readonly Recurring[] } {
  const { occurrences, recurring } = usePrototype();
  const live = occurrences.filter((each) => recurring.some(({ id, paused }) => id === each.recurringId && !paused));
  return { due: live.filter(isDue), upcoming: live.filter((each) => !isDue(each)), recurring };
}

const Count = ({ count }: { readonly count: number }): ReactNode =>
  count === 0 ? null : (
    <span className={`inline-flex min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-text ${typeClasses['figure-sm']}`}>
      <span className="sr-only">도래 </span>
      {count}
    </span>
  );

const Skip = ({ occurrence }: { readonly occurrence: Occurrence }): ReactNode => (
  <button
    type="button"
    onClick={() => {
      settle(occurrence);
    }}
    className={`shrink-0 rounded-control px-2 py-1 text-text-muted hover:text-text ${typeClasses['body-dense']}`}
  >
    건너뛰기
  </button>
);

const When = ({ occurrence }: { readonly occurrence: Occurrence }): ReactNode => (
  <span className={`shrink-0 ${occurrence.late > 0 ? 'text-warning' : 'text-text-muted'} ${typeClasses['body-dense']}`}>
    {shortDay(occurrence.day)} · {lateness(occurrence)}
  </span>
);

function OccurrenceRow({ occurrence, onFill }: { readonly occurrence: Occurrence; readonly onFill: () => void }): ReactNode {
  return (
    <li className="flex items-center gap-1">
      <button
        type="button"
        onClick={() => {
          onFill();
          fill(occurrence);
        }}
        className="flex min-w-0 grow flex-col rounded-control px-2 py-1.5 text-left hover:bg-surface-hover"
      >
        <span className={`flex items-baseline gap-2 ${typeClasses['body-dense']}`}>
          <span className="min-w-0 grow truncate">{occurrence.template.title}</span>
          <span className={typeClasses.figure}>{templateAmountText(occurrence.template)}</span>
        </span>
        <When occurrence={occurrence} />
      </button>
      {isDue(occurrence) ? <Skip occurrence={occurrence} /> : null}
    </li>
  );
}

const Label = ({ children }: { readonly children: ReactNode }): ReactNode => (
  <p className={`px-2 pt-1 font-medium text-text-muted ${typeClasses['body-dense']}`}>{children}</p>
);

function OccurrenceList({ onFill = () => undefined }: { readonly onFill?: () => void }): ReactNode {
  const { due, upcoming } = useLists();
  return (
    <div className="flex max-h-[min(24rem,50dvh)] flex-col gap-1 overflow-y-auto">
      <Label>등록할 거래</Label>
      {due.length === 0 ? <p className={`px-2 text-text-muted ${typeClasses['body-sm']}`}>지금 등록할 반복 거래가 없습니다.</p> : null}
      <ul>{due.map((each) => <OccurrenceRow key={each.id} occurrence={each} onFill={onFill} />)}</ul>
      <Label>다가오는 거래</Label>
      <ul>{upcoming.map((each) => <OccurrenceRow key={each.id} occurrence={each} onFill={onFill} />)}</ul>
    </div>
  );
}

function ManageList(): ReactNode {
  const { recurring } = usePrototype();
  return (
    <ul className="flex max-h-[min(24rem,50dvh)] flex-col overflow-y-auto">
      {recurring.map(({ id, template, rule, paused }) => (
        <li key={id} className={`flex items-center gap-2 px-2 py-1.5 ${typeClasses['body-dense']}`}>
          <span className={`flex min-w-0 grow flex-col ${paused ? 'opacity-50' : ''}`}>
            <span className="truncate">{template.title}</span>
            <span className="text-text-muted">{paused ? '멈춤' : rule}</span>
          </span>
          <button
            type="button"
            onClick={() => {
              set({ ...state, recurring: state.recurring.map((each) => (each.id === id ? { ...each, paused: !paused } : each)) });
            }}
            className="shrink-0 rounded-control px-1 text-text-muted hover:text-text"
          >
            {paused ? '다시 시작' : '멈춤'}
          </button>
          <button type="button" aria-label="수정" className={ROW_ICON_BUTTON}><PencilIcon /></button>
          <button
            type="button"
            aria-label="삭제"
            onClick={() => {
              set({ ...state, recurring: state.recurring.filter((each) => each.id !== id), occurrences: state.occurrences.filter((each) => each.recurringId !== id) });
            }}
            className={ROW_ICON_BUTTON}
          >
            <TrashIcon />
          </button>
        </li>
      ))}
    </ul>
  );
}

const ManageFoot = ({ managing, onToggle }: { readonly managing: boolean; readonly onToggle: () => void }): ReactNode => (
  <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
    {managing ? <button type="button" className={BUTTON}>추가</button> : <span />}
    <button type="button" onClick={onToggle} className={BUTTON}>{managing ? '완료' : '관리'}</button>
  </div>
);

function RecurringPanel({ onFill }: { readonly onFill: () => void }): ReactNode {
  const [managing, setManaging] = useState(false);
  return (
    <div className="flex flex-col gap-2 max-wide:px-4 max-wide:pt-3 max-wide:pb-5">
      {managing ? <ManageList /> : <OccurrenceList onFill={onFill} />}
      <ManageFoot managing={managing} onToggle={() => { setManaging(!managing); }} />
    </div>
  );
}

export function PrototypeButtonLabel({ plain }: { readonly plain: string }): ReactNode {
  const { due } = useLists();
  const pending = useBookRows().filter((row) => row.due).length;
  if (useVariant() === 'A2') {
    return <span className="inline-flex items-center gap-1.5">자주 · 반복 거래 <Count count={pending} /></span>;
  }
  return useVariant() === 'A' ? (
    <span className="inline-flex items-center gap-1.5">자주 · 반복 거래 <Count count={due.length} /></span>
  ) : (
    plain
  );
}

export function PrototypeTabs({ frequent, templates, onFill, onChoose }: { readonly frequent: ReactNode; readonly templates: readonly EntryTemplateOutput[]; readonly onFill: () => void; readonly onChoose: (template: EntryTemplateOutput) => void }): ReactNode {
  const { due } = useLists();
  const pending = useBookRows().filter((row) => row.due).length;
  const variant = useVariant();
  const [tab, setTab] = useState<'frequent' | 'recurring'>((variant === 'A2' ? pending : due.length) > 0 ? 'recurring' : 'frequent');
  if (variant === 'A2') {
    return (
      <div className="flex flex-col gap-1">
        <TabStrip tab={tab} onTab={setTab} count={pending} />
        {tab === 'frequent' ? <FrequentRows templates={templates.length > 0 ? templates : sampleTemplates()} onChoose={onChoose} /> : <RecurringRows onFill={onFill} />}
      </div>
    );
  }
  if (variant !== 'A') return frequent;
  return (
    <div className="flex flex-col gap-2">
      <div role="tablist" className="flex border-b border-border max-wide:px-4 max-wide:pt-2">
        {(['frequent', 'recurring'] as const).map((each) => (
          <button
            key={each}
            type="button"
            role="tab"
            aria-selected={tab === each}
            onClick={() => { setTab(each); }}
            className={`-mb-px inline-flex grow items-center justify-center gap-1.5 border-b-2 px-3 py-2 ${tab === each ? 'border-accent font-semibold text-text' : 'border-transparent text-text-muted'} ${typeClasses['body-sm']}`}
          >
            {each === 'frequent' ? '자주 쓰는 거래' : '반복 거래'}
            {each === 'recurring' ? <Count count={due.length} /> : null}
          </button>
        ))}
      </div>
      {tab === 'frequent' ? frequent : <RecurringPanel onFill={onFill} />}
    </div>
  );
}

function PopoverButton({ children, className }: { readonly children: ReactNode; readonly className: string }): ReactNode {
  const surface = usePickerSurface({ floating: true });
  const { bindRoot, bindTrigger, rootProps } = surface;
  return (
    <div ref={bindRoot} {...rootProps} className="relative flex shrink-0">
      <button
        ref={bindTrigger}
        type="button"
        aria-expanded={surface.expanded}
        onClick={(event) => { surface.open(event.currentTarget, 'open'); }}
        className={className}
      >
        {children}
      </button>
      <PickerPanel surface={surface} label="반복 거래" closeLabel="닫기" className="w-80">
        {() => <RecurringPanel onFill={surface.finish} />}
      </PickerPanel>
    </div>
  );
}

export function VariantBButton(): ReactNode {
  const { due } = useLists();
  if (useVariant() !== 'B') return null;
  return (
    <PopoverButton className={`${BUTTON} inline-flex items-center gap-1.5`}>
      반복 거래 <Count count={due.length} />
    </PopoverButton>
  );
}

export function VariantCSection(): ReactNode {
  const { due, upcoming } = useLists();
  const [managing, setManaging] = useState(false);
  if (useVariant() !== 'C') return null;
  const next = upcoming[0];
  return (
    <section aria-label="반복 거래" className={`flex flex-col gap-2 ${PANEL}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={`inline-flex items-center gap-2 ${PANEL_TITLE}`}>반복 거래 <Count count={due.length} /></h2>
        <button type="button" onClick={() => { setManaging(!managing); }} className={BUTTON}>{managing ? '완료' : '관리'}</button>
      </div>
      {managing ? (
        <>
          <ManageList />
          <div><button type="button" className={BUTTON}>추가</button></div>
        </>
      ) : (
        <>
          <ul className="grid gap-x-6 wide:grid-cols-2">
            {due.map((each) => <OccurrenceRow key={each.id} occurrence={each} onFill={() => undefined} />)}
          </ul>
          {next === undefined ? null : (
            <p className={`px-2 text-text-muted ${typeClasses['body-dense']}`}>다음: {next.template.title}, {shortDay(next.day)}</p>
          )}
        </>
      )}
    </section>
  );
}

export function VariantDChips(): ReactNode {
  const { due } = useLists();
  if (useVariant() !== 'D') return null;
  return (
    <div className="flex items-center gap-2">
      <div className="flex min-w-0 grow gap-2 overflow-x-auto py-0.5">
        {due.map((each) => (
          <button
            key={each.id}
            type="button"
            onClick={() => { fill(each); }}
            className={`inline-flex shrink-0 items-baseline gap-1.5 rounded-full border px-3 py-1 hover:bg-surface-hover ${each.late > 0 ? 'border-warning' : 'border-border-control'} ${typeClasses['body-dense']}`}
          >
            {each.template.title}
            <span className={each.late > 0 ? 'text-warning' : 'text-text-muted'}>{shortDay(each.day)}</span>
          </button>
        ))}
        {due.length === 0 ? <span className={`text-text-muted ${typeClasses['body-dense']}`}>지금 등록할 반복 거래가 없습니다.</span> : null}
      </div>
      <PopoverButton className={`${BUTTON} inline-flex items-center gap-1`}><CalendarIcon /><span className="sr-only wide:not-sr-only">반복 거래</span></PopoverButton>
    </div>
  );
}

export function VariantERows(): ReactNode {
  const { due, upcoming } = useLists();
  const [showing, setShowing] = useState<'due' | 'upcoming' | 'manage'>('due');
  if (useVariant() !== 'E') return null;
  const rows = showing === 'upcoming' ? [...due, ...upcoming] : due;
  return (
    <section aria-label="예정된 거래" className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <h2 className={`inline-flex grow items-center gap-2 ${PANEL_TITLE}`}>예정 <Count count={due.length} /></h2>
        <button type="button" onClick={() => { setShowing(showing === 'upcoming' ? 'due' : 'upcoming'); }} className={BUTTON}>
          {showing === 'upcoming' ? '접기' : `다가오는 ${String(upcoming.length)}건`}
        </button>
        <button type="button" onClick={() => { setShowing(showing === 'manage' ? 'due' : 'manage'); }} className={BUTTON}>
          {showing === 'manage' ? '완료' : '관리'}
        </button>
      </div>
      {showing === 'manage' ? (
        <div className={PANEL}><ManageList /><button type="button" className={`mt-2 ${BUTTON}`}>추가</button></div>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {rows.map((each) => (
            <li key={each.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-panel border border-dashed border-border-control px-2 py-2 wide:px-4">
              <span className={`w-24 shrink-0 ${typeClasses.date}`}>{each.day}</span>
              <span className={`min-w-0 grow truncate font-semibold ${typeClasses['body-sm']}`}>{each.template.title}</span>
              <span className={`${each.late > 0 ? 'text-warning' : 'text-text-muted'} ${typeClasses['body-dense']}`}>{lateness(each)}</span>
              <span className={typeClasses.figure}>{templateAmountText(each.template)}</span>
              <span className="flex shrink-0 items-center max-wide:ml-auto">
                <Skip occurrence={each} />
                <button
                  type="button"
                  onClick={() => {
                    window.scrollTo({ top: 0 });
                    fill(each);
                  }}
                  className={`${BUTTON} inline-flex items-center gap-1`}
                >
                  <BoltIcon />폼에 채우기
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LinkedNotice({ occurrence, onUnlink }: { readonly occurrence: Occurrence; readonly onUnlink: () => void }): ReactNode {
  return (
    <p className={`flex items-center gap-2 text-text-muted ${typeClasses['body-dense']}`}>
      <span>반복 거래 {shortDay(occurrence.day)}분으로 등록됩니다.</span>
      <button type="button" onClick={onUnlink} className="text-accent-text underline">연결 해제</button>
    </p>
  );
}

function step(variant: Variant, by: number): void {
  const next = VARIANTS[(VARIANTS.indexOf(variant) + by + VARIANTS.length) % VARIANTS.length] ?? 'A';
  const url = new URL(window.location.href);
  url.searchParams.set('variant', next);
  window.history.replaceState(null, '', url);
}

export function PrototypeSwitcher(): ReactNode {
  const variant = useVariant();
  const { due } = useLists();
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, dialog, [role="dialog"], [contenteditable]') !== null) return;
      if (event.key === 'ArrowLeft') step(variant, -1);
      if (event.key === 'ArrowRight') step(variant, 1);
    };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); };
  }, [variant]);
  if (process.env.NODE_ENV === 'production') return null;
  return (
    <div
      data-prototype-switcher
      className={`fixed top-2 left-1/2 z-50 wide:top-auto wide:bottom-4 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ground-dark px-4 py-2 whitespace-nowrap text-text-on-dark shadow-lg ${typeClasses['body-sm']}`}
    >
      <button type="button" aria-label="이전 안" onClick={() => { step(variant, -1); }} className="rotate-180"><ChevronIcon /></button>
      <span>{variant} ({VARIANT_NAME[variant]})</span>
      <button type="button" aria-label="다음 안" onClick={() => { step(variant, 1); }}><ChevronIcon /></button>
      <button
        type="button"
        onClick={() => {
          set(seeded(due.length === 0));
          setBook(seededBook());
        }}
        className="border-l border-current pl-3 text-text-muted-on-dark"
      >
        {variant === 'A2' ? '처음으로' : due.length === 0 ? '도래분 되살리기' : '도래 0건으로'}
      </button>
    </div>
  );
}

type Weekend = 'none' | 'before' | 'after';
type Rule = {
  readonly id: string;
  readonly template: EntryTemplateOutput;
  readonly every: 'month' | 'year';
  readonly anchor: string;
  readonly weekend: Weekend;
};
type Entered = { readonly title: string; readonly day: string };
type Book = { readonly rules: readonly Rule[]; readonly entered: readonly Entered[] };
type BookRow = { readonly rule: Rule; readonly day: string; readonly due: boolean; readonly late: number };

const NO_BOOK: Book = { rules: [], entered: [] };
let book = NO_BOOK;
const setBook = (next: Book): void => {
  book = next;
  set({ ...state });
};
const useBook = (): Book => useSyncExternalStore(subscribe, () => book, () => NO_BOOK);

const DAY_MS = 86_400_000;
const utc = (day: string): number => Date.parse(`${day}T00:00:00Z`);
const plus = (day: string, days: number): string => new Date(utc(day) + days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string): number => Math.round((utc(to) - utc(from)) / DAY_MS);

function scheduledDay({ anchor, every }: Rule, turn: number): string {
  const [year = 0, month = 1, day = 1] = anchor.split('-').map(Number);
  const first = new Date(Date.UTC(year, month - 1 + (every === 'month' ? turn : turn * 12), 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  return first.toISOString().slice(0, 10);
}

function offWeekend(day: string, weekend: Weekend): string {
  const weekday = new Date(utc(day)).getUTCDay();
  if (weekend === 'none' || (weekday !== 0 && weekday !== 6)) return day;
  const before = plus(day, weekday === 6 ? -1 : -2);
  const after = plus(day, weekday === 6 ? 2 : 1);
  const [wanted, other] = weekend === 'before' ? [before, after] : [after, before];
  return wanted.slice(0, 7) === day.slice(0, 7) ? wanted : other;
}

function rowOf(rule: Rule, entered: readonly Entered[], today: string): BookRow {
  const period = (day: string): string => day.slice(0, rule.every === 'month' ? 7 : 4);
  const latest = entered
    .filter(({ title }) => title.trim().toLowerCase() === rule.template.title.trim().toLowerCase())
    .reduce((last, { day }) => (day > last ? day : last), '');
  let turn = 0;
  while (period(scheduledDay(rule, turn)) <= period(latest)) turn += 1;
  const day = offWeekend(scheduledDay(rule, turn), rule.weekend);
  return { rule, day, due: day <= today, late: daysBetween(day, today) };
}

function useBookRows(): readonly BookRow[] {
  const { rules, entered } = useBook();
  const { today } = usePrototype();
  return today === '' ? [] : rules.map((rule) => rowOf(rule, entered, today)).sort((a, b) => a.day.localeCompare(b.day));
}

const BOOK_SAMPLES: readonly { title: string; from?: string; blank?: boolean; offset: number; entered?: boolean; every?: 'year'; weekend?: Weekend }[] = [
  { title: '자동차 보험', from: '보험료', offset: -20, every: 'year' },
  { title: '보험료', offset: -32 },
  { title: '월급', offset: -2, entered: true, weekend: 'before' },
  { title: '전기 수도 요금', blank: true, offset: 0 },
  { title: '휴대폰 요금', offset: 0 },
  { title: '동영상 구독', offset: 3 },
  { title: '월세', offset: 5, weekend: 'after' },
  { title: '적금 납입', offset: 9 },
];

function seededBook(): Book {
  const entered: Entered[] = [];
  const rules = BOOK_SAMPLES.flatMap((sample, index): Rule[] => {
    const source = seedTitles.find(({ title }) => title === (sample.from ?? sample.title)) ?? seedTitles[index];
    if (source === undefined) return [];
    const id = `rule-${String(index)}`;
    const anchor = shifted(sample.offset);
    if (sample.entered === true) entered.push({ title: sample.title, day: anchor });
    const template = {
      id,
      title: sample.title,
      memo: '',
      lines: source.lines.map(({ account, side, amount }) => ({ account, side, amount: sample.blank === true ? null : amount })),
    } as unknown as EntryTemplateOutput;
    return [{ id, template, every: sample.every ?? 'month', anchor, weekend: sample.weekend ?? 'none' }];
  });
  return { rules, entered };
}

export function enterInMemory(fields: FormData): void {
  setBook({ ...book, entered: [...book.entered, { title: String(fields.get('title') ?? ''), day: String(fields.get('entryDate') ?? '') }] });
}

function TabStrip({ tab, onTab, count }: { readonly tab: 'frequent' | 'recurring'; readonly onTab: (tab: 'frequent' | 'recurring') => void; readonly count: number }): ReactNode {
  return (
    <div role="tablist" className="flex border-b border-border max-wide:px-4 max-wide:pt-2">
      {(['frequent', 'recurring'] as const).map((each) => (
        <button
          key={each}
          type="button"
          role="tab"
          aria-selected={tab === each}
          onClick={() => { onTab(each); }}
          className={`-mb-px inline-flex grow items-center justify-center gap-1.5 border-b-2 px-3 py-2 ${tab === each ? 'border-accent font-semibold text-text' : 'border-transparent text-text-muted'} ${typeClasses['body-sm']}`}
        >
          {each === 'frequent' ? '자주 쓰는 거래' : '반복 거래'}
          {each === 'recurring' ? <Count count={count} /> : null}
        </button>
      ))}
    </div>
  );
}

function RowMenu({ up, onDelete }: { readonly up: boolean; readonly onDelete: () => void }): ReactNode {
  return (
    <ActionMenu
      items={[{ id: 'edit', label: '수정' }, { id: 'delete', label: '삭제' }]}
      start={0}
      onChoose={(id) => { if (id === 'delete') onDelete(); }}
      menuLabel="거래 작업"
      triggerLabel="거래 작업"
      triggerClassName={ROW_ICON_BUTTON}
      wrapperClassName="relative flex shrink-0"
      placement={{ className: `absolute right-0 ${up ? 'bottom-full' : 'top-full'}` }}
    >
      <EllipsisIcon />
    </ActionMenu>
  );
}

const ROWS = 'flex flex-col max-wide:px-4 max-wide:pt-2';
const ROW_BUTTON = 'flex min-w-0 grow flex-col rounded-control px-2 py-1.5 text-left hover:bg-surface-hover';
const AddFoot = (): ReactNode => (
  <div className="border-t border-border pt-2 max-wide:mx-4 max-wide:pb-5">
    <button type="button" className={BUTTON}>추가</button>
  </div>
);

function FrequentRows({ templates, onChoose }: { readonly templates: readonly EntryTemplateOutput[]; readonly onChoose: (template: EntryTemplateOutput) => void }): ReactNode {
  return (
    <>
      <ul className={ROWS}>
        {templates.map((template, index) => (
          <li key={template.id} className={`flex items-center gap-1 ${typeClasses['body-dense']}`}>
            <button type="button" aria-label={`${template.title} 이동`} className="shrink-0 cursor-grab text-text-muted"><GripIcon /></button>
            <button type="button" onClick={() => { onChoose(template); }} className={ROW_BUTTON}>
              <span className="flex w-full items-baseline gap-2">
                <span className="min-w-0 grow truncate">{template.title}</span>
                <span className={typeClasses.figure}>{templateAmountText(template)}</span>
              </span>
            </button>
            <RowMenu up={index > 1 && index >= templates.length - 2} onDelete={() => undefined} />
          </li>
        ))}
      </ul>
      <AddFoot />
    </>
  );
}

function RecurringRows({ onFill }: { readonly onFill: () => void }): ReactNode {
  const rows = useBookRows();
  return (
    <>
      <ul className={ROWS}>
        {rows.map(({ rule, day, due, late }, index) => (
          <li key={rule.id} className={`flex items-center gap-1 ${typeClasses['body-dense']}`}>
            <button
              type="button"
              onClick={() => {
                onFill();
                filler?.({ id: rule.id, recurringId: rule.id, template: rule.template, day, late });
              }}
              className={ROW_BUTTON}
            >
              <span className="flex w-full items-baseline gap-2">
                <span className="min-w-0 grow truncate">{rule.template.title}</span>
                <span className={typeClasses.figure}>{templateAmountText(rule.template)}</span>
              </span>
              <span className={due ? 'font-medium text-warning' : 'text-text-muted'}>
                {rule.every === 'month' ? '매월' : '매년'} · {shortDay(day)}{late === 0 ? ' · 오늘' : ''}
              </span>
            </button>
            <RowMenu
              up={index > 1 && index >= rows.length - 2}
              onDelete={() => { setBook({ ...book, rules: book.rules.filter(({ id }) => id !== rule.id) }); }}
            />
          </li>
        ))}
      </ul>
      <AddFoot />
    </>
  );
}

const sampleTemplates = (): readonly EntryTemplateOutput[] =>
  seedTitles
    .filter(({ title, lines }) => lines.length === 2 && !BOOK_SAMPLES.some((sample) => sample.title === title))
    .slice(0, 5)
    .map(({ title, lines }, index) => ({
      id: `frequent-${String(index)}`,
      title,
      memo: '',
      lines: lines.map(({ account, side, amount }) => ({ account, side, amount: index === 1 ? null : amount })),
    })) as unknown as readonly EntryTemplateOutput[];

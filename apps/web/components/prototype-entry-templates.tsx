'use client';

import { accountsIn, type ChartOutput, type Money, type OfferedTitle, type PostedEntry, type Side } from '@repo/contracts';
import { BoltIcon, ChevronIcon, PencilIcon, TrashIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { formatAmount } from './amount';
import { BUTTON, ROW_ICON_BUTTON } from './control-classes';
import { linesOn } from './entry-lines';
import { PickerPanel, usePickerSurface } from './picker-surface';

export const PROTOTYPE_QUESTION =
  'PROTOTYPE #1433: how much should a row of the Entry template list show? Three variants on /entries, ?variant=A|B|C. Samples come from the latest Titles, in memory.';

const VARIANTS = ['A', 'B', 'C'] as const;
type Variant = (typeof VARIANTS)[number];
const VARIANT_NAME: Readonly<Record<Variant, string>> = {
  A: '내용만',
  B: '내용 + 계정 요약 + 금액',
  C: '내용 + 금액',
};
const SAMPLES = 10;
const BLANK = '' as unknown as Money;

const sample = (title: OfferedTitle, index: number, names: ReadonlyMap<string, string>): PostedEntry => {
  const blank = index % 3 === 1;
  const lines = title.lines.map((line) => ({
    ...line,
    accountName: names.get(line.account) ?? '',
    amount: blank ? BLANK : line.amount,
  }));
  const debits = title.lines.filter((line) => line.side === 'debit').reduce((sum, line) => sum + Number(line.amount), 0);
  return {
    id: title.title,
    entryDate: '',
    title: title.title,
    memo: '',
    lines,
    total: blank ? BLANK : debits,
    createdAt: '',
  } as unknown as PostedEntry;
};

const isBlank = (entry: PostedEntry): boolean => String(entry.total) === '';

const accountsOn = (entry: PostedEntry, side: Side): string => {
  const [first, ...rest] = linesOn(entry, side);
  return `${first?.accountName ?? ''}${rest.length === 0 ? '' : ` 외 ${String(rest.length)}`}`;
};

function Amount({ entry }: { readonly entry: PostedEntry }): ReactNode {
  return isBlank(entry) ? (
    <span className="shrink-0 text-text-muted">금액 입력</span>
  ) : (
    <span className={`shrink-0 ${typeClasses.figure}`}>{formatAmount(entry.total)}</span>
  );
}

const ROW = `w-full rounded-control px-2 text-left hover:bg-ground ${typeClasses['body-sm']}`;

function VariantA({ entry }: { readonly entry: PostedEntry }): ReactNode {
  return <span className="block truncate py-2">{entry.title}</span>;
}

function VariantB({ entry }: { readonly entry: PostedEntry }): ReactNode {
  return (
    <span className="flex flex-col gap-0.5 py-2">
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate font-semibold">{entry.title}</span>
        <Amount entry={entry} />
      </span>
      <span className={`truncate text-text-muted ${typeClasses['body-dense']}`}>
        {accountsOn(entry, 'debit')} ← {accountsOn(entry, 'credit')}
      </span>
    </span>
  );
}

function VariantC({ entry }: { readonly entry: PostedEntry }): ReactNode {
  return (
    <span className="flex items-baseline justify-between gap-3 py-2">
      <span className="min-w-0 truncate">{entry.title}</span>
      <Amount entry={entry} />
    </span>
  );
}

const ROW_OF = { A: VariantA, B: VariantB, C: VariantC } as const;

export function PrototypeEntryTemplates({
  chart,
  titles,
  onPick,
}: {
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly onPick: (entry: PostedEntry) => void;
}): ReactNode {
  const asked = useSearchParams().get('variant');
  const variant = VARIANTS.find((each) => each === asked) ?? 'A';
  const surface = usePickerSurface({ floating: true });
  const { bindRoot, bindTrigger, rootProps } = surface;
  const [managing, setManaging] = useState(false);
  const samples = useMemo(() => {
    const names = new Map<string, string>(accountsIn(chart).map((account) => [account.id, account.name]));
    const multi = titles.filter((title) => title.lines.length > 2).slice(0, 2);
    const simple = titles.filter((title) => title.lines.length === 2).slice(0, SAMPLES - multi.length);
    return [...simple.slice(0, 3), ...multi, ...simple.slice(3)].map((title, index) => sample(title, index, names));
  }, [chart, titles]);
  const Row = ROW_OF[variant];

  return (
    <div ref={bindRoot} {...rootProps} className="relative flex min-w-0">
      <button
        ref={bindTrigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={surface.expanded}
        onClick={(event) => {
          setManaging(false);
          surface.open(event.currentTarget, 'open');
        }}
        className={`${BUTTON} inline-flex items-center gap-1.5`}
      >
        <BoltIcon />
        자주 쓰는 거래
      </button>
      <PickerPanel surface={surface} label="자주 쓰는 거래" closeLabel="닫기" className="w-80">
        {() => (
          <div className="flex flex-col max-wide:px-2 max-wide:pb-4">
            <ul className="max-h-96 overflow-y-auto">
              {samples.map((entry) => (
                <li key={entry.title} className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={managing}
                    onClick={() => {
                      surface.finish();
                      onPick(entry);
                    }}
                    className={`min-w-0 grow ${ROW}`}
                  >
                    <Row entry={entry} />
                  </button>
                  {managing ? (
                    <>
                      <button type="button" aria-label="수정" className={ROW_ICON_BUTTON}><PencilIcon /></button>
                      <button type="button" aria-label="삭제" className={ROW_ICON_BUTTON}><TrashIcon /></button>
                    </>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="mt-1 flex justify-between border-t border-border px-2 pt-2">
              {managing ? <button type="button" className={`text-accent-text ${typeClasses['body-sm']}`}>+ 추가</button> : <span />}
              <button
                type="button"
                onClick={() => {
                  setManaging((current) => !current);
                }}
                className={`text-accent-text ${typeClasses['body-sm']}`}
              >
                {managing ? '완료' : '관리'}
              </button>
            </div>
          </div>
        )}
      </PickerPanel>
      <PrototypeSwitcher variant={variant} />
    </div>
  );
}

function PrototypeSwitcher({ variant }: { readonly variant: Variant }): ReactNode {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent): void => {
      const target = event.target;
      if (target instanceof HTMLElement && target.closest('input, textarea, select, [contenteditable], [role="tab"]') !== null) return;
      if (event.key === 'ArrowLeft') step(variant, -1);
      if (event.key === 'ArrowRight') step(variant, 1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [variant]);
  if (process.env.NODE_ENV === 'production') return null;
  return (
    <div
      onPointerDown={(event) => {
        event.stopPropagation();
      }}
      className={`fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-full bg-ground-dark px-4 py-2 whitespace-nowrap text-text-on-dark shadow-lg ${typeClasses['body-sm']}`}
    >
      <button type="button" aria-label="이전 안" onClick={() => { step(variant, -1); }} className="rotate-180"><ChevronIcon /></button>
      <span>{variant} ({VARIANT_NAME[variant]})</span>
      <button type="button" aria-label="다음 안" onClick={() => { step(variant, 1); }}><ChevronIcon /></button>
    </div>
  );
}

function step(variant: Variant, by: number): void {
  const next = VARIANTS[(VARIANTS.indexOf(variant) + by + VARIANTS.length) % VARIANTS.length] ?? 'A';
  const url = new URL(window.location.href);
  url.searchParams.set('variant', next);
  window.history.replaceState(null, '', url);
}

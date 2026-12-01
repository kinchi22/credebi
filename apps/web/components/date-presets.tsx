'use client';

import { useTranslations } from 'next-intl';
import {
  RELATIVE_DIRECTIONS,
  currentPeriod,
  monthPreset,
  quarterPreset,
  relativePresetsFor,
  yearPreset,
  type DayRange,
  type PresetGranularity,
  type Quarter,
  type RelativePreset,
} from '@repo/core/entries';
import { BoltIcon, ChevronIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BUTTON, TODAY_MARK } from './control-classes';
import { STEP_BUTTON } from './month-grid';
import { PickerPanel, usePickerSurface } from './picker-surface';
import {
  FIRST_YEAR,
  LAST_YEAR,
  YEARS_A_PAGE,
  firstYearOfPage,
  gridMove,
  pageAfter,
  pageBefore,
  yearsOfPage,
} from './preset-grid';
import { SheetPanels, SheetTabs } from './sheet';

const CATEGORIES = ['year', 'quarter', 'month', 'relative'] as const;

type Category = (typeof CATEGORIES)[number];

const FIRST_CATEGORY: Category = 'month';

const QUARTERS: readonly Quarter[] = [1, 2, 3, 4];

const MONTHS_A_YEAR = 12;

const GRID_COLUMNS = 4;

const POPOVER_WIDTH = 'w-88';

const SHEET_FRAME = 'fixed inset-x-0 bottom-0 z-20';

const PANEL = 'flex min-h-48 flex-col gap-2 px-2 pt-3 pb-2 max-wide:px-4 max-wide:pb-5';

const CHOICE = `whitespace-nowrap rounded-control px-1.5 py-2 ${typeClasses['body-dense']} hover:bg-ground focus:outline-2 focus:outline-offset-2 focus:outline-focus`;
const IDLE_CHOICE = `${CHOICE} text-text`;
const CURRENT_CHOICE = `${CHOICE} ${TODAY_MARK}`;

export type DatePresetsProps = {
  readonly granularity: PresetGranularity;
  readonly today: string | undefined;
  readonly onChoose: (range: DayRange) => void;
};

type Choose = (range: DayRange) => void;

type GridChoice = {
  readonly key: string | number;
  readonly name: string;
  readonly label: string;
  readonly range: DayRange;
  readonly current: boolean;
};

type ChoiceGridProps = {
  readonly choices: readonly GridChoice[];
  readonly onChoose: Choose;
};

function ChoiceGrid({ choices, onChoose }: ChoiceGridProps): ReactNode {
  const [active, setActive] = useState(Math.max(0, choices.findIndex((choice) => choice.current)));
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = gridMove(event.key, active, choices.length, GRID_COLUMNS);
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    setActive(next);
    buttons.current[next]?.focus();
  };

  return (
    <div className="grid grid-cols-4 gap-1" onKeyDown={move}>
      {choices.map((choice, index) => (
        <button
          key={choice.key}
          ref={(element) => {
            buttons.current[index] = element;
          }}
          type="button"
          aria-label={choice.name}
          aria-current={choice.current ? 'date' : undefined}
          tabIndex={index === active ? 0 : -1}
          onFocus={() => {
            setActive(index);
          }}
          onClick={() => {
            onChoose(choice.range);
          }}
          className={choice.current ? CURRENT_CHOICE : IDLE_CHOICE}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}

const yearText = (year: number): string => String(year).padStart(4, '0');

type StepperProps = {
  readonly title: string;
  readonly previousLabel: string;
  readonly nextLabel: string;
  readonly onPrevious: (() => void) | undefined;
  readonly onNext: (() => void) | undefined;
};

function Stepper({ title, previousLabel, nextLabel, onPrevious, onNext }: StepperProps): ReactNode {
  return (
    <div className="flex items-center justify-between">
      <button
        type="button"
        aria-label={previousLabel}
        disabled={onPrevious === undefined}
        onClick={onPrevious}
        className={STEP_BUTTON}
      >
        <span className="inline-flex rotate-180">
          <ChevronIcon />
        </span>
      </button>
      <span className={`${typeClasses.date} font-semibold text-text`}>{title}</span>
      <button
        type="button"
        aria-label={nextLabel}
        disabled={onNext === undefined}
        onClick={onNext}
        className={STEP_BUTTON}
      >
        <ChevronIcon />
      </button>
    </div>
  );
}

type PanelProps = {
  readonly today: string;
  readonly onChoose: Choose;
};

function YearPanel({ today, onChoose }: PanelProps): ReactNode {
  const t = useTranslations('datePresets');
  const current = currentPeriod(today);
  const [first, setFirst] = useState(firstYearOfPage(current.year));
  const before = pageBefore(first);
  const after = pageAfter(first);

  return (
    <>
      <Stepper
        title={t('yearsRange', { first: yearText(first), last: yearText(first + YEARS_A_PAGE - 1) })}
        previousLabel={t('previousYears')}
        nextLabel={t('nextYears')}
        onPrevious={
          before === undefined
            ? undefined
            : () => {
                setFirst(before);
              }
        }
        onNext={
          after === undefined
            ? undefined
            : () => {
                setFirst(after);
              }
        }
      />
      <ChoiceGrid
        key={first}
        choices={yearsOfPage(first).map((year) => ({
          key: year,
          name: yearText(year),
          label: yearText(year),
          range: yearPreset(year).range,
          current: year === current.year,
        }))}
        onChoose={onChoose}
      />
    </>
  );
}

type CalendarPanelProps = PanelProps & {
  readonly choicesOf: (year: number, current: ReturnType<typeof currentPeriod>) => readonly GridChoice[];
};

function CalendarPanel({ today, onChoose, choicesOf }: CalendarPanelProps): ReactNode {
  const monthInput = useTranslations('monthInput');
  const current = currentPeriod(today);
  const [year, setYear] = useState(current.year);

  return (
    <>
      <Stepper
        title={yearText(year)}
        previousLabel={monthInput('previousYear')}
        nextLabel={monthInput('nextYear')}
        onPrevious={
          year > FIRST_YEAR
            ? () => {
                setYear(year - 1);
              }
            : undefined
        }
        onNext={
          year < LAST_YEAR
            ? () => {
                setYear(year + 1);
              }
            : undefined
        }
      />
      <ChoiceGrid key={year} choices={choicesOf(year, current)} onChoose={onChoose} />
    </>
  );
}

function QuarterPanel({ today, onChoose }: PanelProps): ReactNode {
  const t = useTranslations('datePresets');
  return (
    <CalendarPanel
      today={today}
      onChoose={onChoose}
      choicesOf={(year, current) =>
        QUARTERS.map((quarter) => {
          const label = t('quarter', { quarter: String(quarter) });
          return {
            key: quarter,
            name: t('periodOfYear', { period: label, year: yearText(year) }),
            label,
            range: quarterPreset(year, quarter).range,
            current: year === current.year && quarter === current.quarter,
          };
        })
      }
    />
  );
}

function MonthPanel({ today, onChoose }: PanelProps): ReactNode {
  const t = useTranslations('datePresets');
  return (
    <CalendarPanel
      today={today}
      onChoose={onChoose}
      choicesOf={(year, current) =>
        Array.from({ length: MONTHS_A_YEAR }, (_, offset) => {
          const month = offset + 1;
          const label = t('month', { month });
          return {
            key: month,
            name: t('periodOfYear', { period: label, year: yearText(year) }),
            label,
            range: monthPreset(year, month).range,
            current: year === current.year && month === current.month,
          };
        })
      }
    />
  );
}

type RelativePanelProps = PanelProps & {
  readonly granularity: PresetGranularity;
};

function RelativePanel({ granularity, today, onChoose }: RelativePanelProps): ReactNode {
  const t = useTranslations('datePresets');
  const presets = relativePresetsFor(granularity, today);
  const relativeName = (preset: RelativePreset): string =>
    t(`relative.${preset.direction}`, { months: preset.months });

  return (
    <div className="grid grid-cols-3 gap-3">
      {RELATIVE_DIRECTIONS.map((direction) => (
        <div key={direction} className="flex flex-col">
          {presets
            .filter((preset) => preset.direction === direction)
            .map((preset) => {
              const name = relativeName(preset);
              return (
                <button
                  key={name}
                  type="button"
                  aria-label={name}
                  onClick={() => {
                    onChoose(preset.range);
                  }}
                  className={`${IDLE_CHOICE} text-left`}
                >
                  {name}
                </button>
              );
            })}
        </div>
      ))}
    </div>
  );
}

type PickerTabsProps = DatePresetsProps & {
  readonly today: string;
};

function PickerTabs({ granularity, today, onChoose }: PickerTabsProps): ReactNode {
  const t = useTranslations('datePresets');
  const id = useId();
  const [shown, setShown] = useState<Category>(FIRST_CATEGORY);
  const tabId = (category: Category): string => `${id}-${category}-tab`;
  const panelId = `${id}-panel`;

  useEffect(() => {
    document.getElementById(`${id}-${FIRST_CATEGORY}-tab`)?.focus();
  }, [id]);

  return (
    <>
      <SheetTabs
        tabs={CATEGORIES}
        shown={shown}
        onShow={setShown}
        tabId={tabId}
        panelId={() => panelId}
        label={(category) => t(`categories.${category}`)}
      />
      <SheetPanels tabs={CATEGORIES} shown={shown} onShow={setShown} tabId={tabId}>
        <div key={shown} id={panelId} role="tabpanel" aria-labelledby={tabId(shown)} className={PANEL}>
          {shown === 'year' ? <YearPanel today={today} onChoose={onChoose} /> : null}
          {shown === 'quarter' ? <QuarterPanel today={today} onChoose={onChoose} /> : null}
          {shown === 'month' ? <MonthPanel today={today} onChoose={onChoose} /> : null}
          {shown === 'relative' ? (
            <RelativePanel granularity={granularity} today={today} onChoose={onChoose} />
          ) : null}
        </div>
      </SheetPanels>
    </>
  );
}

export function DatePresets({ granularity, today, onChoose }: DatePresetsProps): ReactNode {
  const t = useTranslations('datePresets');
  const surface = usePickerSurface({ outside: 'dismisses', portalled: true });
  const { bindRoot, bindTrigger, rootProps } = surface;

  const choose = (range: DayRange): void => {
    surface.finish();
    onChoose(range);
  };

  return (
    <div ref={bindRoot} {...rootProps} className="relative flex min-w-0 max-wide:col-span-2">
      <button
        ref={bindTrigger}
        type="button"
        aria-expanded={surface.expanded}
        aria-controls={surface.controls}
        disabled={today === undefined}
        onClick={(event) => {
          surface.open(event.currentTarget, today);
        }}
        className={`${BUTTON} inline-flex min-w-0 max-w-full items-center gap-2 max-wide:w-full`}
      >
        <BoltIcon />
        <span className="truncate">{t('choosePeriod')}</span>
      </button>
      <PickerPanel
        surface={surface}
        label={t('choosePeriod')}
        closeLabel={t('close')}
        className={POPOVER_WIDTH}
        sheetBodyClassName=""
        sheetClassName={SHEET_FRAME}
      >
        {(start) => <PickerTabs granularity={granularity} today={start} onChoose={choose} />}
      </PickerPanel>
    </div>
  );
}

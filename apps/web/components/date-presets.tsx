'use client';

import { useTranslations } from 'next-intl';
import {
  RELATIVE_DIRECTIONS,
  currentPeriod,
  monthAfter,
  yearOf,
  monthPreset,
  quarterPreset,
  relativePresetsFor,
  yearPreset,
  type DayRange,
  type PresetGranularity,
  type Quarter,
} from '@repo/core/entries';
import { BoltIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BUTTON, TODAY_MARK } from './control-classes';
import { MONTHS_A_YEAR, isCalendarYear, steppedMonth, yearText } from './month-text';
import { PickerPanel, usePickerSurface } from './picker-surface';
import { MATRIX_COLUMNS, firstYearOfPage, gridMove, matrixMove, pageAfter, pageBefore, yearsOfPage } from './preset-grid';
import { SheetPanels, SheetTabs } from './sheet';
import { YearStepper } from './year-stepper';

const CATEGORIES = ['year', 'quarter', 'month', 'relative'] as const;

type Category = (typeof CATEGORIES)[number];

const FIRST_CATEGORY: Category = 'month';

const QUARTERS: readonly Quarter[] = [1, 2, 3, 4];

const POPOVER_WIDTH = 'w-88';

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
    const next = gridMove(event.key, active, choices.length);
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

type PanelProps = {
  readonly today: string;
  readonly onChoose: Choose;
};

function YearPanel({ today, onChoose }: PanelProps): ReactNode {
  const t = useTranslations('datePresets');
  const current = currentPeriod(today);
  const [first, setFirst] = useState(firstYearOfPage(isCalendarYear, current.year));
  const before = pageBefore(isCalendarYear, first);
  const after = pageAfter(isCalendarYear, first);

  return (
    <>
      <YearStepper
        title={t('yearsRange', { first: yearText(first), last: yearText(first + MONTHS_A_YEAR - 1) })}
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
  const [active, setActive] = useState(monthAfter(today, 0));
  const previousYear = steppedMonth(active, -MONTHS_A_YEAR);
  const nextYear = steppedMonth(active, MONTHS_A_YEAR);
  const year = yearOf(active);

  return (
    <>
      <YearStepper
        title={yearText(year)}
        previousLabel={monthInput('previousYear')}
        nextLabel={monthInput('nextYear')}
        onPrevious={
          previousYear === undefined
            ? undefined
            : () => {
                setActive(previousYear);
              }
        }
        onNext={
          nextYear === undefined
            ? undefined
            : () => {
                setActive(nextYear);
              }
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
  const [active, setActive] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const lengths = presets.filter((preset) => preset.direction === RELATIVE_DIRECTIONS[0]);

  const move = (event: KeyboardEvent<HTMLTableElement>): void => {
    const next = matrixMove(event.key, active, presets.length);
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    setActive(next);
    buttons.current[next]?.focus();
  };

  return (
    <table className="w-full table-fixed border-separate border-spacing-0" onKeyDown={move}>
      <thead>
        <tr>
          {RELATIVE_DIRECTIONS.map((direction) => (
            <th
              key={direction}
              scope="col"
              className={`px-1.5 pb-1 text-left font-normal text-text-muted ${typeClasses['body-sm']}`}
            >
              {t(`matrix.${direction}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lengths.map((length, row) => (
          <tr key={length.months}>
            <th scope="row" className="sr-only">
              {t('matrix.length', { months: length.months })}
            </th>
            {RELATIVE_DIRECTIONS.map((direction, column) => {
              const index = row * MATRIX_COLUMNS + column;
              const preset = presets[index];
              if (preset?.direction !== direction) {
                return null;
              }
              const name = t(`relative.${preset.direction}`, { months: preset.months });
              return (
                <td key={direction} className="p-0">
                  <button
                    ref={(element) => {
                      buttons.current[index] = element;
                    }}
                    type="button"
                    aria-label={name}
                    tabIndex={index === active ? 0 : -1}
                    onFocus={() => {
                      setActive(index);
                    }}
                    onClick={() => {
                      onChoose(preset.range);
                    }}
                    className={`${IDLE_CHOICE} w-full text-left`}
                  >
                    {name}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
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
  const surface = usePickerSurface({ floating: true });
  const { bindRoot, bindTrigger, rootProps } = surface;

  const choose = (range: DayRange): void => {
    surface.finish();
    onChoose(range);
  };

  return (
    <div ref={bindRoot} {...rootProps} className="relative flex min-w-0">
      <button
        ref={bindTrigger}
        type="button"
        aria-label={t('choosePeriod')}
        aria-expanded={surface.expanded}
        aria-controls={surface.controls}
        disabled={today === undefined}
        onClick={(event) => {
          surface.open(event.currentTarget, today);
        }}
        className={`${BUTTON} inline-flex min-w-0 max-w-full items-center gap-2 max-wide:max-w-10 max-wide:gap-1 max-wide:px-2`}
      >
        <span className="inline-flex shrink-0"><BoltIcon /></span>
        <span className="truncate">{t('choosePeriod')}</span>
      </button>
      <PickerPanel
        surface={surface}
        label={t('choosePeriod')}
        closeLabel={t('close')}
        className={POPOVER_WIDTH}
      >
        {(start) => <PickerTabs granularity={granularity} today={start} onChoose={choose} />}
      </PickerPanel>
    </div>
  );
}

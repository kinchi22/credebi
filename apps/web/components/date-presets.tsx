'use client';

import { useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import {
  RELATIVE_DIRECTIONS,
  appliedPreset,
  currentPeriod,
  monthAfter,
  monthRangeOf,
  yearOf,
  monthPreset,
  presetParam,
  quarterPreset,
  relativePresetsFor,
  yearPreset,
  type DayRange,
  type PresetChoice,
  type PresetGranularity,
  type Quarter,
} from '@repo/core/entries';
import { BoltIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { BUTTON } from './control-classes';
import { MONTHS_A_YEAR, isCalendarYear, steppedMonth, yearText } from './month-text';
import { CATEGORIES, rememberTab, rememberedTab, type Category } from './remembered-tab';
import { PickerPanel, usePickerSurface } from './picker-surface';
import { firstYearOfPage, gridMove, matrixMove, pageAfter, pageBefore, yearsOfPage } from './preset-grid';
import { SheetPanels, SheetTabs, useSheetTabs } from './sheet';
import { YearStepper } from './year-stepper';

const QUARTERS: readonly Quarter[] = [1, 2, 3, 4];

const POPOVER_WIDTH = 'w-88';

const PANEL = 'flex min-h-48 flex-col gap-2 px-2 pt-3 pb-2 max-wide:px-4 max-wide:pb-5';

const CHOICE = `whitespace-nowrap rounded-control px-1.5 py-2 ${typeClasses['body-dense']} hover:bg-ground focus:outline-2 focus:outline-offset-2 focus:outline-focus`;
const IDLE_CHOICE = `${CHOICE} text-text`;
const APPLIED_CHOICE = `${CHOICE} bg-surface-chosen text-text hover:bg-surface-chosen`;

export type DatePresetsProps = {
  readonly granularity: PresetGranularity;
  readonly today: string | undefined;
  readonly pageRange: DayRange | undefined;
  readonly chosen: PresetChoice | undefined;
  readonly onChoose: (range: DayRange, choice: PresetChoice) => void;
};

type Choose = (range: DayRange, choice: PresetChoice) => void;

type CurrentKind = Exclude<PresetChoice['kind'], 'relative'>;

type GridChoice = {
  readonly key: string | number;
  readonly label: string;
  readonly choice: PresetChoice;
  readonly range: DayRange;
  readonly current: CurrentKind | undefined;
};

type Applied = PresetChoice | undefined;

function opensOn(applied: Applied, today: string): string {
  switch (applied?.kind) {
    case 'quarter':
      return monthRangeOf(quarterPreset(applied.year, applied.quarter).range).from;
    case 'month':
      return monthRangeOf(monthPreset(applied.year, applied.month).range).from;
    default:
      return monthAfter(today, 0);
  }
}

const tabOpenedOn = (applied: Applied, screen: string): Category =>
  applied === undefined ? rememberedTab(screen) : applied.kind;

const isApplied = (applied: Applied, choice: PresetChoice): boolean =>
  applied !== undefined && presetParam(applied) === presetParam(choice);

function usePresetName(): (choice: PresetChoice) => string {
  const t = useTranslations('datePresets');
  return (choice) => {
    switch (choice.kind) {
      case 'year':
        return yearText(choice.year);
      case 'quarter':
        return t('periodOfYear', {
          period: t('quarter', { quarter: String(choice.quarter) }),
          year: yearText(choice.year),
        });
      case 'month':
        return t('periodOfYear', { period: t('month', { month: choice.month }), year: yearText(choice.year) });
      case 'relative':
        return t(`relative.${choice.direction}`, { months: choice.months });
    }
  };
}

type ChoiceGridProps = {
  readonly choices: readonly GridChoice[];
  readonly applied: Applied;
  readonly onChoose: Choose;
};

type Step = (key: string, index: number, count: number) => number | undefined;

function useRovingFocus(count: number, initial: number, step: Step) {
  const [active, setActive] = useState(initial);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    const next = step(event.key, active, count);
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    setActive(next);
    buttons.current[next]?.focus();
  };

  const itemProps = (index: number) => ({
    ref: (element: HTMLButtonElement | null): void => {
      buttons.current[index] = element;
    },
    tabIndex: index === active ? 0 : -1,
    onFocus: (): void => {
      setActive(index);
    },
  });

  return { onKeyDown, itemProps };
}

function ChoiceGrid({ choices, applied, onChoose }: ChoiceGridProps): ReactNode {
  const t = useTranslations('datePresets');
  const nameOf = usePresetName();
  const appliedAt = choices.findIndex((choice) => isApplied(applied, choice.choice));
  const currentAt = choices.findIndex((choice) => choice.current !== undefined);
  const roving = useRovingFocus(choices.length, appliedAt >= 0 ? appliedAt : Math.max(0, currentAt), gridMove);

  return (
    <div className="grid grid-cols-4 gap-1" onKeyDown={roving.onKeyDown}>
      {choices.map((choice, index) => {
        const name = nameOf(choice.choice);
        const pressed = isApplied(applied, choice.choice);
        return (
          <button
            key={choice.key}
            {...roving.itemProps(index)}
            type="button"
            aria-label={choice.current ? t(`current.${choice.current}`, { name }) : name}
            aria-pressed={pressed}
            onClick={() => {
              onChoose(choice.range, choice.choice);
            }}
            className={`${pressed ? APPLIED_CHOICE : IDLE_CHOICE} relative`}
          >
            {choice.label}
            {choice.current ? (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 size-1.5 rounded-control bg-accent"
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

type PanelProps = {
  readonly today: string;
  readonly applied: Applied;
  readonly onChoose: Choose;
};

function YearPanel({ today, applied, onChoose }: PanelProps): ReactNode {
  const t = useTranslations('datePresets');
  const current = currentPeriod(today);
  const [first, setFirst] = useState(
    firstYearOfPage(isCalendarYear, applied?.kind === 'year' ? applied.year : current.year),
  );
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
          label: yearText(year),
          choice: { kind: 'year', year },
          range: yearPreset(year).range,
          current: year === current.year ? 'year' : undefined,
        }))}
        applied={applied}
        onChoose={onChoose}
      />
    </>
  );
}

type CalendarPanelProps = PanelProps & {
  readonly choicesOf: (year: number, current: ReturnType<typeof currentPeriod>) => readonly GridChoice[];
};

function CalendarPanel({ today, applied, onChoose, choicesOf }: CalendarPanelProps): ReactNode {
  const monthInput = useTranslations('monthInput');
  const current = currentPeriod(today);
  const [active, setActive] = useState(opensOn(applied, today));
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
      <ChoiceGrid key={year} choices={choicesOf(year, current)} applied={applied} onChoose={onChoose} />
    </>
  );
}

function QuarterPanel({ today, applied, onChoose }: PanelProps): ReactNode {
  const t = useTranslations('datePresets');
  return (
    <CalendarPanel
      today={today}
      applied={applied}
      onChoose={onChoose}
      choicesOf={(year, current) =>
        QUARTERS.map((quarter) => ({
          key: quarter,
          label: t('quarter', { quarter: String(quarter) }),
          choice: { kind: 'quarter', year, quarter },
          range: quarterPreset(year, quarter).range,
          current: year === current.year && quarter === current.quarter ? 'quarter' : undefined,
        }))
      }
    />
  );
}

function MonthPanel({ today, applied, onChoose }: PanelProps): ReactNode {
  const t = useTranslations('datePresets');
  return (
    <CalendarPanel
      today={today}
      applied={applied}
      onChoose={onChoose}
      choicesOf={(year, current) =>
        Array.from({ length: MONTHS_A_YEAR }, (_, offset) => {
          const month = offset + 1;
          return {
            key: month,
            label: t('month', { month }),
            choice: { kind: 'month', year, month },
            range: monthPreset(year, month).range,
            current: year === current.year && month === current.month ? 'month' : undefined,
          };
        })
      }
    />
  );
}

type RelativePanelProps = PanelProps & {
  readonly granularity: PresetGranularity;
};

function RelativePanel({ granularity, today, applied, onChoose }: RelativePanelProps): ReactNode {
  const t = useTranslations('datePresets');
  const nameOf = usePresetName();
  const presets = relativePresetsFor(granularity, today);
  const columns = RELATIVE_DIRECTIONS.length;
  const lengths = [...new Set(presets.map((preset) => preset.months))];
  const rows = lengths.map((months) => ({
    months,
    cells: RELATIVE_DIRECTIONS.map((direction) => {
      const preset = presets.find((found) => found.direction === direction && found.months === months);
      if (!preset) throw new Error(`the Relative matrix has no ${direction} ${String(months)} preset`);
      return preset;
    }),
  }));
  const roving = useRovingFocus(rows.length * columns, 0, (key, index, count) =>
    matrixMove(key, index, count, columns),
  );

  return (
    <table className="w-full table-fixed border-separate border-spacing-0" onKeyDown={roving.onKeyDown}>
      <thead>
        <tr>
          <td className="w-0 p-0" />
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
        {rows.map((row, rowIndex) => (
          <tr key={row.months}>
            <th scope="row" className="w-0 overflow-hidden p-0">
              <span className="sr-only">{t('matrix.length', { months: row.months })}</span>
            </th>
            {row.cells.map((preset, column) => {
              const choice: PresetChoice = { kind: 'relative', direction: preset.direction, months: preset.months };
              const name = nameOf(choice);
              const pressed = isApplied(applied, choice);
              return (
                <td key={preset.direction} className="p-0">
                  <button
                    {...roving.itemProps(rowIndex * columns + column)}
                    type="button"
                    aria-label={name}
                    aria-pressed={pressed}
                    onClick={() => {
                      onChoose(preset.range, choice);
                    }}
                    className={`${pressed ? APPLIED_CHOICE : IDLE_CHOICE} w-full text-left`}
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

type PickerTabsProps = {
  readonly granularity: PresetGranularity;
  readonly screen: string;
  readonly today: string;
  readonly applied: Applied;
  readonly onChoose: Choose;
};

function PickerTabs({ granularity, screen, today, applied, onChoose }: PickerTabsProps): ReactNode {
  const t = useTranslations('datePresets');
  const id = useId();
  const [opened] = useState(() => tabOpenedOn(applied, screen));
  const [shown, setShown] = useState<Category>(opened);
  const tabs = useSheetTabs({ tabs: CATEGORIES, shown, onShow: setShown, idBase: id });

  const openedTabId = tabs.strip.tabId(opened);

  useEffect(() => {
    document.getElementById(openedTabId)?.focus();
  }, [openedTabId]);

  return (
    <>
      <SheetTabs
        {...tabs.strip}
        label={(category) => t(`categories.${category}`)}
      />
      <SheetPanels {...tabs.area}>
        {CATEGORIES.map((category) => (
          <div key={category} {...tabs.panel(category)} className={tabs.visible(category) ? PANEL : 'hidden'}>
            {category === 'year' && tabs.visible('year') ? (
              <YearPanel today={today} applied={applied} onChoose={onChoose} />
            ) : null}
            {category === 'quarter' && tabs.visible('quarter') ? (
              <QuarterPanel today={today} applied={applied} onChoose={onChoose} />
            ) : null}
            {category === 'month' && tabs.visible('month') ? (
              <MonthPanel today={today} applied={applied} onChoose={onChoose} />
            ) : null}
            {category === 'relative' && tabs.visible('relative') ? (
              <RelativePanel granularity={granularity} today={today} applied={applied} onChoose={onChoose} />
            ) : null}
          </div>
        ))}
      </SheetPanels>
    </>
  );
}

export function DatePresets({ granularity, today, pageRange, chosen, onChoose }: DatePresetsProps): ReactNode {
  const t = useTranslations('datePresets');
  const screen = usePathname();
  const nameOf = usePresetName();
  const surface = usePickerSurface({ floating: true });
  const { bindRoot, bindTrigger, rootProps } = surface;
  const applied =
    today === undefined || pageRange === undefined ? undefined : appliedPreset(pageRange, today, granularity, chosen);
  const triggerName = applied === undefined ? t('choosePeriod') : nameOf(applied);

  const choose: Choose = (range, choice) => {
    rememberTab(screen, choice.kind);
    surface.finish();
    onChoose(range, choice);
  };

  return (
    <div ref={bindRoot} {...rootProps} className="relative flex min-w-0">
      <button
        ref={bindTrigger}
        type="button"
        aria-label={triggerName}
        aria-expanded={surface.expanded}
        aria-controls={surface.controls}
        disabled={today === undefined}
        onClick={(event) => {
          surface.open(event.currentTarget, today);
        }}
        className={`${BUTTON} inline-flex min-w-0 max-w-full items-center gap-2 max-wide:max-w-10 max-wide:gap-1 max-wide:px-2`}
      >
        <span className="inline-flex shrink-0"><BoltIcon /></span>
        <span className="truncate">{triggerName}</span>
      </button>
      <PickerPanel
        surface={surface}
        label={t('choosePeriod')}
        closeLabel={t('close')}
        className={POPOVER_WIDTH}
      >
        {(start) => <PickerTabs granularity={granularity} screen={screen} today={start} applied={applied} onChoose={choose} />}
      </PickerPanel>
    </div>
  );
}

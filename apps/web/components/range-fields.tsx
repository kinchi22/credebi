'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import {
  PRESET_FIELD,
  STEP_BY_DAYS,
  STEP_FIELD,
  daysOfRange,
  monthRangeOf,
  presetChoiceOf,
  presetParam,
  type DayRange,
  type PeriodStep,
  type PresetChoice,
  type PresetGranularity,
} from '@repo/core/entries';
import { PANEL_TITLE } from '@repo/ui';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { DATE_CONTROL, FIELD } from './control-classes';
import { DatePresets } from './date-presets';
import { PeriodStepButtons } from './period-step-buttons';
import { MonthInput } from './month-input';
import { DayInput } from './day-input';
import { stepsByDays, type LastSubmit } from './step-by-days';

export type RangeFieldNames = {
  readonly from: string;
  readonly to: string;
};

export type RangeFieldsProps = {
  readonly heading: { readonly id: string; readonly text: string };
  readonly granularity: PresetGranularity;
  readonly names: RangeFieldNames;
  readonly from: string | undefined;
  readonly to: string | undefined;
  readonly today: string | undefined;
  readonly children?: ReactNode;
};

type RangeFieldProps = {
  readonly id: string;
  readonly name: string;
  readonly value: string;
  readonly onValue: (value: string) => void;
  readonly onEmptied: () => void;
  readonly onHalfTyped: (halfTyped: boolean) => void;
  readonly today: string | undefined;
};

const RANGE_ROOT = 'wide:w-fit';

const NEITHER_HALF_TYPED = { from: false, to: false };

type HiddenField = { readonly name: string; readonly value: string };

const STEPPED_BY_DAYS: HiddenField = { name: STEP_FIELD, value: STEP_BY_DAYS };

function DayField({ id, name, value, onValue, onEmptied, onHalfTyped }: RangeFieldProps): ReactNode {
  return (
    <DayInput
      id={id}
      name={name}
      day={value}
      onDay={onValue}
      onEmptied={onEmptied}
      onHalfTyped={onHalfTyped}
      required
      autoComplete="off"
      className={DATE_CONTROL}
      rootClassName={RANGE_ROOT}
    />
  );
}

function MonthField({ id, name, value, onValue, onEmptied, onHalfTyped, today }: RangeFieldProps): ReactNode {
  return <MonthInput id={id} name={name} month={value} onMonth={onValue} onEmptied={onEmptied} onHalfTyped={onHalfTyped} today={today} className={DATE_CONTROL} rootClassName={RANGE_ROOT} />;
}

type Unit = {
  readonly labels: 'dayRange' | 'monthRange';
  readonly Field: (props: RangeFieldProps) => ReactNode;
  readonly shownRange: (range: DayRange) => DayRange;
  readonly shownDays: (range: DayRange) => DayRange;
};

const UNITS: Readonly<Record<PresetGranularity, Unit>> = {
  day: { labels: 'dayRange', Field: DayField, shownRange: (range) => range, shownDays: (range) => range },
  month: {
    labels: 'monthRange',
    Field: MonthField,
    shownRange: monthRangeOf,
    shownDays: daysOfRange,
  },
};

export function RangeFields({
  heading,
  granularity,
  names,
  from: initialFrom,
  to: initialTo,
  today,
  children,
}: RangeFieldsProps): ReactNode {
  const unit = UNITS[granularity];
  const t = useTranslations(unit.labels);
  const id = useId();
  const page = { from: initialFrom ?? '', to: initialTo ?? '' };
  const [from, setFrom] = useState(page.from);
  const [to, setTo] = useState(page.to);
  const [pushes, setPushes] = useState(0);
  const params = useSearchParams();
  const urlChoice = presetChoiceOf(params.get(PRESET_FIELD));
  const query = params.toString();
  const [heldQuery, setHeldQuery] = useState(query);
  const [lastSubmit, setLastSubmit] = useState<LastSubmit | undefined>(undefined);
  if (query !== heldQuery) {
    setHeldQuery(query);
    setLastSubmit(undefined);
  }
  const [halfTyped, setHalfTyped] = useState(NEITHER_HALF_TYPED);
  const [hidden, setHidden] = useState<HiddenField | undefined>(undefined);
  const fields = useRef<HTMLDivElement>(null);
  const pageRange =
    initialFrom !== undefined && initialTo !== undefined
      ? unit.shownDays({ from: initialFrom, to: initialTo })
      : undefined;

  useEffect(() => {
    const form = fields.current?.closest('form');
    const forgetStep = (): void => {
      setLastSubmit('withoutStep');
    };
    form?.addEventListener('submit', forgetStep);
    return () => {
      form?.removeEventListener('submit', forgetStep);
    };
  }, []);

  const submitRange = (shown: DayRange, field?: HiddenField): void => {
    flushSync(() => {
      setFrom(shown.from);
      setTo(shown.to);
      setHidden(field);
      setHalfTyped(NEITHER_HALF_TYPED);
      setPushes((count) => count + 1);
    });
    fields.current?.closest('form')?.requestSubmit();
    setHidden(undefined);
  };

  const submitPreset = (range: DayRange, choice: PresetChoice): void => {
    submitRange(unit.shownRange(range), { name: PRESET_FIELD, value: presetParam(choice) });
    setLastSubmit('withoutStep');
  };

  const submitStep = (step: PeriodStep): void => {
    submitRange(step.range, step.byDays ? STEPPED_BY_DAYS : undefined);
    setLastSubmit(step);
  };

  return (
    <>
      <div className="flex w-full items-center gap-2">
        <h2 id={heading.id} className={PANEL_TITLE}>
          {heading.text}
        </h2>
        <PeriodStepButtons
          granularity={granularity}
          shown={
            halfTyped.from || halfTyped.to
              ? undefined
              : { range: { from, to }, byDays: stepsByDays({ from, to }, lastSubmit, page, params.get(STEP_FIELD)) }
          }
          onStep={submitStep}
        />
      </div>

      <div
        ref={fields}
        className="grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-3 wide:contents"
      >
        <div className={FIELD}>
          <label htmlFor={`${id}-from`}>{t('from')}</label>
          <unit.Field
            key={pushes}
            id={`${id}-from`}
            name={names.from}
            value={from}
            onValue={setFrom}
            onEmptied={() => {
              setFrom('');
            }}
            onHalfTyped={(unfinished) => {
              setHalfTyped((fields) => ({ ...fields, from: unfinished }));
            }}
            today={today}
          />
        </div>
        <div className={FIELD}>
          <label htmlFor={`${id}-to`}>{t('to')}</label>
          <unit.Field
            key={pushes}
            id={`${id}-to`}
            name={names.to}
            value={to}
            onValue={setTo}
            onEmptied={() => {
              setTo('');
            }}
            onHalfTyped={(unfinished) => {
              setHalfTyped((fields) => ({ ...fields, to: unfinished }));
            }}
            today={today}
          />
        </div>
        <DatePresets
          granularity={granularity}
          today={today}
          pageRange={pageRange}
          chosen={urlChoice}
          onChoose={submitPreset}
        />
        {hidden ? <input type="hidden" name={hidden.name} value={hidden.value} /> : null}
      </div>

      {children}
    </>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import {
  calendarDaySchema,
  NO_REPEAT,
  REPEAT_FORM_FIELDS,
  repeatEverySchema,
  weekendSchema,
  type RepeatEvery,
  type Weekend,
} from '@repo/contracts';
import { monthEndDiffers } from '@repo/core/entry-templates';
import { PANEL_FRAME } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useId, useState, type ReactNode } from 'react';
import {
  CHOSEN_SEGMENT,
  DATE_CONTROL,
  DENSE_FIELD,
  FIELD_LABEL,
  SEGMENT,
  SEGMENT_RADIO,
  UNCHOSEN_SEGMENT,
} from './control-classes';
import { DayInput } from './day-input';

export type RepeatDraft = {
  readonly every: RepeatEvery | typeof NO_REPEAT;
  readonly firstDay: string;
  readonly monthEnd: boolean;
  readonly weekend: Weekend;
};

const EVERY_CHOICES = [NO_REPEAT, ...repeatEverySchema.options] as const;

const MONTH_END_CHOICES = ['sameDay', 'lastDay'] as const;

type ChoicesProps<Choice extends string> = {
  readonly legend: string;
  readonly name: string;
  readonly choices: readonly Choice[];
  readonly chosen: Choice;
  readonly label: (choice: Choice) => string;
  readonly value: (choice: Choice) => string;
  readonly onChoose: (choice: Choice) => void;
};

function Choices<Choice extends string>({
  legend,
  name,
  choices,
  chosen,
  label,
  value,
  onChoose,
}: ChoicesProps<Choice>): ReactNode {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
      <legend className={`mb-1 p-0 ${FIELD_LABEL}`}>{legend}</legend>
      <div className={`flex flex-wrap p-0.5 ${PANEL_FRAME}`}>
        {choices.map((choice) => (
          <label key={choice} className={`relative flex flex-auto ${typeClasses['body-sm']}`}>
            <input
              type="radio"
              name={name}
              value={value(choice)}
              checked={chosen === choice}
              onChange={() => {
                onChoose(choice);
              }}
              className={SEGMENT_RADIO}
            />
            <span
              className={`flex-1 text-center ${SEGMENT} ${chosen === choice ? `font-semibold ${CHOSEN_SEGMENT}` : UNCHOSEN_SEGMENT}`}
            >
              {label(choice)}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function RepeatFields({ initial }: { readonly initial: RepeatDraft }): ReactNode {
  const t = useTranslations('entryTemplates.repeat');
  const id = useId();
  const [draft, setDraft] = useState(initial);
  const change = (changed: Partial<RepeatDraft>): void => {
    setDraft((current) => ({ ...current, ...changed }));
  };
  const { every, firstDay, monthEnd, weekend } = draft;
  const offersMonthEnd =
    every !== NO_REPEAT && calendarDaySchema.safeParse(firstDay).success && monthEndDiffers(every, firstDay);

  const monthEndChoice = monthEnd ? 'lastDay' : 'sameDay';

  return (
    <>
      <Choices
        legend={t('label')}
        name={REPEAT_FORM_FIELDS.every}
        choices={EVERY_CHOICES}
        chosen={every}
        label={(choice) => t(choice)}
        value={(choice) => choice}
        onChoose={(choice) => {
          change({ every: choice });
        }}
      />
      {every === NO_REPEAT ? null : (
        <>
          <div className={DENSE_FIELD}>
            <label htmlFor={`${id}-first-day`} className={FIELD_LABEL}>{t('firstDay')}</label>
            <DayInput
              id={`${id}-first-day`}
              name={REPEAT_FORM_FIELDS.firstDay}
              day={firstDay}
              onDay={(day) => {
                change({ firstDay: day });
              }}
              required
              className={DATE_CONTROL}
            />
          </div>
          {offersMonthEnd ? (
            <Choices
              legend={t('monthEnd')}
              name={REPEAT_FORM_FIELDS.monthEnd}
              choices={MONTH_END_CHOICES}
              chosen={monthEndChoice}
              label={(choice) => t(choice)}
              value={(choice) => String(choice === 'lastDay')}
              onChoose={(choice) => {
                change({ monthEnd: choice === 'lastDay' });
              }}
            />
          ) : null}
          <Choices
            legend={t('weekend')}
            name={REPEAT_FORM_FIELDS.weekend}
            choices={weekendSchema.options}
            chosen={weekend}
            label={(choice) => t(choice)}
            value={(choice) => choice}
            onChoose={(choice) => {
              change({ weekend: choice });
            }}
          />
          <p className={`text-text-muted ${typeClasses['body-dense']}`}>{t(`hint.${every}`)}</p>
        </>
      )}
    </>
  );
}

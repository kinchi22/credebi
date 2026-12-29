'use client';

import { useTranslations } from 'next-intl';
import { entryFormModeSchema, type EntryFormMode } from '@repo/contracts';
import { useId, type ChangeEvent, type ReactNode } from 'react';
import { typeClasses } from '@repo/ui/type-classes';
import {
  CHOSEN_SEGMENT,
  LEGEND,
  MODE_GROUP,
  MODE_OPTION,
  MODE_SEGMENT,
  SEGMENT_RADIO,
  SETTINGS_CHOICE_WIDTH,
  FIRST_SETTINGS_ROW,
  UNCHOSEN_SEGMENT,
} from './control-classes';
import { ModeDrawing } from './mode-drawing';
import { useSavedChoice, type SettingChange } from './use-saved-choice';
import { DANGER_TEXT } from './text-classes';

export type EntryFormModeChoiceProps = {
  readonly chosen: EntryFormMode;
  readonly action: (entryFormMode: string) => Promise<SettingChange>;
};

export function EntryFormModeChoice({ chosen, action }: EntryFormModeChoiceProps): ReactNode {
  const t = useTranslations();
  const { selected, refused, pending, choose } = useSavedChoice(chosen, action);
  const id = useId();

  const change = (event: ChangeEvent<HTMLInputElement>): void => {
    choose(entryFormModeSchema.parse(event.currentTarget.value));
  };

  return (
    <div className="flex flex-col gap-2">
      <fieldset className={FIRST_SETTINGS_ROW}>
        <legend className={`float-left p-0 ${LEGEND}`}>
          {t('settingsPage.entryFormMode')}
        </legend>
        <div className={`${MODE_GROUP} ${SETTINGS_CHOICE_WIDTH}`}>
          {entryFormModeSchema.options.map((mode) => (
            <label key={mode} className={MODE_OPTION}>
              <input
                type="radio"
                name={id}
                value={mode}
                checked={selected === mode}
                disabled={pending}
                onChange={change}
                aria-labelledby={`${id}-${mode}-name`}
                aria-describedby={`${id}-${mode}-description`}
                className={SEGMENT_RADIO}
              />
              <span
                className={`${MODE_SEGMENT} ${selected === mode ? CHOSEN_SEGMENT : UNCHOSEN_SEGMENT}`}
              >
                <ModeDrawing mode={mode} />
                <span
                  id={`${id}-${mode}-name`}
                  className={selected === mode ? 'font-semibold' : undefined}
                >
                  {t(`settingsPage.entryFormModes.${mode}`)}
                </span>
                <span id={`${id}-${mode}-description`} className={typeClasses['body-dense']}>
                  {t(`settingsPage.entryFormModeDescriptions.${mode}`)}
                </span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {refused ? (
        <p role="alert" className={DANGER_TEXT}>
          {t('settingsPage.notSaved')}
        </p>
      ) : null}
    </div>
  );
}

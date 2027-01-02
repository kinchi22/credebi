'use client';

import { languageSchema, type Language } from '@repo/contracts';
import { GlobeIcon } from '@repo/ui';
import { useLocale, useTranslations } from 'next-intl';
import { useTransition, type ReactNode } from 'react';
import { ActionMenu } from './action-menu';
import { ON_DARK_FOCUS, QUIET_ON_DARK, TEXT_BUTTON, TEXT_BUTTON_SHAPE } from './control-classes';

export type LanguageSwitchProps = {
  readonly action: (language: Language) => Promise<void>;
  readonly onDark?: boolean;
};

const ON_DARK_BUTTON = `inline-flex items-center justify-center rounded-control ${QUIET_ON_DARK} ${ON_DARK_FOCUS}`;

const WRAPPER = 'relative flex justify-center';
const MENU_ABOVE = 'absolute bottom-full mb-1';
const MENU_BELOW = 'absolute top-full right-0 mt-1';

const LANGUAGES = languageSchema.options;

export function LanguageSwitch({ action, onDark = false }: LanguageSwitchProps): ReactNode {
  const t = useTranslations('language');
  const current = useLocale();
  const [, startTransition] = useTransition();

  return (
    <ActionMenu
      items={LANGUAGES.map((language) => ({
        id: language,
        label: t(`names.${language}`),
        lang: language,
        checked: language === current,
      }))}
      start={LANGUAGES.indexOf(current)}
      onChoose={(language) => {
        if (language !== current) {
          startTransition(async () => {
            await action(language);
          });
        }
      }}
      menuLabel={t('label')}
      triggerClassName={onDark ? `${TEXT_BUTTON_SHAPE} ${ON_DARK_BUTTON}` : TEXT_BUTTON}
      wrapperClassName={WRAPPER}
      placement={{ className: onDark ? MENU_BELOW : MENU_ABOVE }}
    >
      <GlobeIcon />
      {t('label')}
    </ActionMenu>
  );
}

'use client';

import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { SETTINGS_PATH } from '../server/return-path';
import { GuardedLink } from './guarded-link';
import { WarningWithHelpTip } from './help-tip';
import { LINK } from './text-classes';

export type NeedsMultiLineMarkProps = {
  readonly title: string;
  readonly forTemplate?: boolean;
};

export function NeedsMultiLineMark({ title, forTemplate = false }: NeedsMultiLineMarkProps): ReactNode {
  const t = useTranslations();
  return (
    <WarningWithHelpTip message={t('needsMultiLineMode.mark')}>
      {t.rich(forTemplate ? 'needsMultiLineMode.templateExplanation' : 'needsMultiLineMode.explanation', {
        title,
        settings: (chunks) => (
          <GuardedLink href={SETTINGS_PATH} className={LINK}>
            {chunks}
          </GuardedLink>
        ),
      })}
    </WarningWithHelpTip>
  );
}

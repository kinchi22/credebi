import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { CONTACT_PATH } from '../server/return-path';
import { GuardedLink } from './guarded-link';
import { LINK } from './text-classes';

export function NoAccessNotice(): ReactNode {
  const t = useTranslations('assistantPage');
  return (
    <div role="alert" className={`flex flex-col items-start gap-1 ${typeClasses['body-sm']}`}>
      <p>{t('noAccess')}</p>
      <GuardedLink href={CONTACT_PATH} className={LINK}>
        {t('contact')}
      </GuardedLink>
    </div>
  );
}

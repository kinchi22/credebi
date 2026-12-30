import { typeClasses } from '@repo/ui/type-classes';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { CONTACT_PATH } from '../server/return-path';
import { LINK } from './text-classes';

export function NoAccessNotice(): ReactNode {
  const t = useTranslations('assistantPage');
  return (
    <div role="alert" className={`flex flex-col items-start gap-1 ${typeClasses['body-sm']}`}>
      <p>{t('noAccess')}</p>
      <Link href={CONTACT_PATH} className={LINK}>
        {t('contact')}
      </Link>
    </div>
  );
}

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';
import { CONTACT_PATH } from '../server/return-path';
import { LEGEND, SETTINGS_ROW } from './control-classes';
import { LINK, MUTED_TEXT } from './text-classes';

export function ContactSection(): ReactNode {
  const t = useTranslations('settingsPage');
  const titleId = useId();

  return (
    <section aria-labelledby={titleId} className={SETTINGS_ROW}>
      <div className="flex flex-col gap-1">
        <h3 id={titleId} className={LEGEND}>
          {t('contactTitle')}
        </h3>
        <p className={MUTED_TEXT}>{t('contactDescription')}</p>
      </div>
      <Link href={CONTACT_PATH} className={LINK}>
        {t('contactLink')}
      </Link>
    </section>
  );
}

import { typeClasses } from '@repo/ui/type-classes';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { LINK } from './text-classes';

const LEGAL_PAGES = [{ key: 'terms', href: '/terms' }] as const;

export type LegalLinksProps = {
  readonly centred?: boolean;
};

export function LegalLinks({ centred = false }: LegalLinksProps): ReactNode {
  const t = useTranslations('legalLinks');
  return (
    <nav aria-label={t('label')} className={`flex flex-wrap gap-x-4 gap-y-1 ${centred ? 'justify-center' : 'justify-start'}`}>
      {LEGAL_PAGES.map((page) => (
        <Link key={page.key} href={page.href} className={`${typeClasses['body-sm']} ${LINK}`}>
          {t(page.key)}
        </Link>
      ))}
    </nav>
  );
}

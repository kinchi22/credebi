import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { LINK } from './text-classes';

const LEGAL_PAGES = [{ key: 'terms', href: '/terms' }] as const;

export function LegalLinks({ className = '' }: { readonly className?: string }): ReactNode {
  const t = useTranslations('legalLinks');
  return (
    <nav className={`flex flex-wrap justify-center gap-x-4 gap-y-1 ${className}`}>
      {LEGAL_PAGES.map((page) => (
        <Link key={page.key} href={page.href} className={LINK}>
          {t(page.key)}
        </Link>
      ))}
    </nav>
  );
}

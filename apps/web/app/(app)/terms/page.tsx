import { typeClasses } from '@repo/ui/type-classes';
import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { LegalPage, LegalSection } from '../../../components/legal-page';
import { createContext } from '../../../server/context';
import { createCaller } from '../../../server/root-router';
import { chooseLanguage } from '../sign-in/actions';

export const dynamic = 'force-dynamic';

const EFFECTIVE_ON = '2026-12-15';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('termsPage.title') };
}

export default async function TermsPage(): Promise<ReactNode> {
  const t = await getTranslations('termsPage');
  const signedIn = await createCaller(await createContext()).auth.signedIn().catch(() => false);

  return (
    <LegalPage title={t('title')} effectiveOn={EFFECTIVE_ON} chooseLanguage={signedIn ? null : chooseLanguage}>
      <p className={typeClasses.body}>{t('intro')}</p>
      <LegalSection heading={t('asIs.heading')} paragraphs={[t('asIs.body')]} />
      <LegalSection heading={t('changes.heading')} paragraphs={[t('changes.body')]} />
      <LegalSection
        heading={t('conduct.heading')}
        paragraphs={[t('conduct.intro')]}
        items={[
          t('conduct.items.unlawful'),
          t('conduct.items.othersData'),
          t('conduct.items.disrupt'),
          t('conduct.items.automate'),
        ]}
      />
    </LegalPage>
  );
}

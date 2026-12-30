import { typeClasses } from '@repo/ui/type-classes';
import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { type ReactNode } from 'react';
import { LegalPage, LegalSection } from '../../../components/legal-page';
import { LINK } from '../../../components/text-classes';
import { CONTACT_PATH } from '../../../server/return-path';
import { isSignedIn } from '../../../server/signed-in-read-request';
import { chooseLanguage } from '../sign-in/actions';

export const dynamic = 'force-dynamic';

const EFFECTIVE_ON = '2026-12-30';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('privacyPage.title') };
}

export default async function PrivacyPage(): Promise<ReactNode> {
  const t = await getTranslations('privacyPage');
  const signedIn = await isSignedIn();

  return (
    <LegalPage title={t('title')} effectiveOn={EFFECTIVE_ON} chooseLanguage={signedIn ? null : chooseLanguage}>
      <p className={typeClasses.body}>{t('intro')}</p>
      <LegalSection
        heading={t('collected.heading')}
        paragraphs={[t('collected.intro')]}
        items={[t('collected.items.google'), t('collected.items.books'), t('collected.items.clients'), t('collected.items.assistant')]}
      />
      <LegalSection
        heading={t('why.heading')}
        paragraphs={[t('why.intro')]}
        items={[t('why.items.google'), t('why.items.books'), t('why.items.clients'), t('why.items.assistant')]}
      />
      <LegalSection
        heading={t('processors.heading')}
        paragraphs={[t('processors.intro')]}
        items={[
          t('processors.items.google'),
          t('processors.items.vercel'),
          t('processors.items.neon'),
          t('processors.items.resend'),
          t('processors.items.anthropic'),
        ]}
      />
      <LegalSection heading={t('assistant.heading')} paragraphs={[t('assistant.sent'), t('assistant.kept')]} />
      <LegalSection
        heading={t('cookies.heading')}
        paragraphs={[t('cookies.intro')]}
        items={[t('cookies.items.session'), t('cookies.items.language'), t('cookies.items.signInPending')]}
      />
      <LegalSection heading={t('notSold.heading')} paragraphs={[t('notSold.body')]} />
      <LegalSection heading={t('deletion.heading')} paragraphs={[t('deletion.body'), t('deletion.backupsNote')]} />
      <LegalSection
        heading={t('backups.heading')}
        paragraphs={[t('backups.body'), t('backups.longer')]}
        items={[t('backups.items.snapshot'), t('backups.items.recovery')]}
        closing={[t('backups.closing')]}
      />
      <LegalSection
        heading={t('contact.heading')}
        paragraphs={[
          t.rich('contact.body', {
            contact: (chunks) => (
              <Link href={CONTACT_PATH} className={LINK}>
                {chunks}
              </Link>
            ),
          }),
          t('contact.delivery'),
        ]}
      />
    </LegalPage>
  );
}

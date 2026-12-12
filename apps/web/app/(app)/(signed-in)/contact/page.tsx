import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { type ReactNode } from 'react';
import { MessageToTheOwnerForm } from '../../../../components/message-to-the-owner-form';
import { MUTED_TEXT, PAGE_HEADING } from '../../../../components/text-classes';
import { sendMessage } from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('contactPage.title') };
}

export default async function ContactPage(): Promise<ReactNode> {
  const t = await getTranslations();

  return (
    <>
      <h1 className={PAGE_HEADING}>{t('contactPage.title')}</h1>
      <p className={MUTED_TEXT}>{t('contactPage.description')}</p>
      <MessageToTheOwnerForm action={sendMessage} />
    </>
  );
}

import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { type ReactNode } from 'react';
import { LoadingSection } from '../../../../components/loading-section';
import {
  SettingsAccountsSection,
  SettingsConnectionsSection,
  SettingsDeletionSection,
  SettingsEntryFormModeSection,
  SettingsLanguageSection,
} from '../../../../components/settings-sections';
import {
  AccountsSkeleton,
  ConnectionsSkeleton,
  DeletionSkeleton,
  EntryFormModeSkeleton,
  LanguageSkeleton,
} from '../../../../components/settings-skeletons';
import { LEGEND, SETTINGS_ROW } from '../../../../components/control-classes';
import { LINK, MUTED_TEXT, PAGE_HEADING } from '../../../../components/text-classes';
import { CONTACT_PATH } from '../../../../server/return-path';
import {
  addAccount,
  addAccountGroup,
  changeEntryFormMode,
  changeLanguage,
  deleteAccount,
  deleteAccountGroup,
  deleteUser,
  editAccount,
  editAccountGroup,
  moveChartNode,
  revokeConnection,
} from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('settingsPage.title') };
}

export default async function SettingsPage(): Promise<ReactNode> {
  const t = await getTranslations();

  return (
    <>
      <h1 className={PAGE_HEADING}>{t('settingsPage.title')}</h1>
      <LoadingSection name={t('settingsPage.entryFormMode')} skeleton={<EntryFormModeSkeleton />}>
        <SettingsEntryFormModeSection action={changeEntryFormMode} />
      </LoadingSection>
      <LoadingSection name={t('accountsSection.title')} skeleton={<AccountsSkeleton />}>
        <SettingsAccountsSection
          actions={{
            addAccount,
            editAccount,
            addAccountGroup,
            editAccountGroup,
            deleteAccount,
            deleteAccountGroup,
            moveChartNode,
          }}
        />
      </LoadingSection>
      <LoadingSection name={t('language.label')} skeleton={<LanguageSkeleton />}>
        <SettingsLanguageSection action={changeLanguage} />
      </LoadingSection>
      <LoadingSection name={t('connectionsSection.title')} skeleton={<ConnectionsSkeleton />}>
        <SettingsConnectionsSection action={revokeConnection} />
      </LoadingSection>
      <LoadingSection name={t('deletionSection.title')} skeleton={<DeletionSkeleton />}>
        <SettingsDeletionSection action={deleteUser} />
      </LoadingSection>
      <section aria-labelledby="contact-title" className={SETTINGS_ROW}>
        <div className="flex flex-col gap-1">
          <h3 id="contact-title" className={LEGEND}>
            {t('settingsPage.contactLink')}
          </h3>
          <p className={MUTED_TEXT}>{t('settingsPage.contactDescription')}</p>
        </div>
        <Link href={CONTACT_PATH} className={LINK}>
          {t('settingsPage.contactLink')}
        </Link>
      </section>
    </>
  );
}

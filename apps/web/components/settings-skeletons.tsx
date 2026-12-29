import { entryFormModeSchema, languageSchema } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import {
  CONNECTIONS_SECTION,
  DANGER_OUTLINE_BUTTON,
  FIRST_SETTINGS_ROW,
  LANGUAGE_OPTION,
  LANGUAGE_SEGMENT,
  LEGEND,
  MODE_GROUP,
  MODE_OPTION,
  MODE_SEGMENT,
  SEGMENT_GROUP,
  SETTINGS_CHOICE_WIDTH,
  SETTINGS_ROW,
  SETTINGS_SECTION,
} from './control-classes';
import { ModeDrawing } from './mode-drawing';
import {
  SkeletonBlock,
  SkeletonLine,
  SkeletonOverContent,
  SkeletonRowsPanel,
  SkeletonSection,
} from './skeleton';
import { MUTED_TEXT } from './text-classes';

const LINE_OVER_TEXT = 'absolute inset-y-0 left-0 my-auto w-full';
const BLOCK_OVER_CONTROL = 'absolute inset-0';

export function EntryFormModeSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('settingsPage.entryFormMode') })}
      className={FIRST_SETTINGS_ROW}
    >
      <SkeletonOverContent block={<SkeletonLine className={`${LINE_OVER_TEXT} max-w-32`} />}>
        <div className={LEGEND}>{t('settingsPage.entryFormMode')}</div>
      </SkeletonOverContent>
      <SkeletonOverContent
        className={SETTINGS_CHOICE_WIDTH}
        block={<SkeletonBlock className={BLOCK_OVER_CONTROL} />}
      >
        <div className={MODE_GROUP}>
          {entryFormModeSchema.options.map((mode) => (
            <div key={mode} className={MODE_OPTION}>
              <span className={MODE_SEGMENT}>
                <ModeDrawing mode={mode} />
                <span>{t(`settingsPage.entryFormModes.${mode}`)}</span>
                <span className={typeClasses['body-dense']}>
                  {t(`settingsPage.entryFormModeDescriptions.${mode}`)}
                </span>
              </span>
            </div>
          ))}
        </div>
      </SkeletonOverContent>
    </SkeletonSection>
  );
}

export function LanguageSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('language.label') })}
      className={SETTINGS_ROW}
    >
      <SkeletonOverContent block={<SkeletonLine className={`${LINE_OVER_TEXT} max-w-24`} />}>
        <div className={LEGEND}>{t('language.label')}</div>
      </SkeletonOverContent>
      <SkeletonOverContent
        className={SETTINGS_CHOICE_WIDTH}
        block={<SkeletonBlock className={BLOCK_OVER_CONTROL} />}
      >
        <div className={SEGMENT_GROUP}>
          {languageSchema.options.map((language) => (
            <div key={language} lang={language} className={LANGUAGE_OPTION}>
              <span className={LANGUAGE_SEGMENT}>{t(`language.names.${language}`)}</span>
            </div>
          ))}
        </div>
      </SkeletonOverContent>
    </SkeletonSection>
  );
}

export function AccountsSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('accountsSection.title') })}
      className={SETTINGS_SECTION}
    >
      <div className="flex min-h-control items-center justify-between gap-3">
        <SkeletonLine className="w-24" />
        <SkeletonLine className="w-32" />
      </div>
      <SkeletonRowsPanel />
    </SkeletonSection>
  );
}

export function DeletionSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('deletionSection.title') })}
      className={SETTINGS_ROW}
    >
      <SkeletonOverContent
        className="gap-1"
        block={<SkeletonLine className={`${LINE_OVER_TEXT} max-w-48`} />}
      >
        <div className={LEGEND}>{t('deletionSection.title')}</div>
        <p className={MUTED_TEXT}>{t('deletionSection.description')}</p>
      </SkeletonOverContent>
      <SkeletonOverContent block={<SkeletonBlock className={BLOCK_OVER_CONTROL} />}>
        <div className={DANGER_OUTLINE_BUTTON}>{t('deletionSection.open')}</div>
      </SkeletonOverContent>
    </SkeletonSection>
  );
}

export function ConnectionsSkeleton(): ReactNode {
  const t = useTranslations();
  return (
    <SkeletonSection
      message={t('sectionState.loading', { section: t('connectionsSection.title') })}
      className={CONNECTIONS_SECTION}
    >
      <div className="flex min-h-control items-center justify-between gap-2">
        <SkeletonLine className="w-28" />
        <SkeletonBlock className="h-control w-32" />
      </div>
      <SkeletonRowsPanel />
    </SkeletonSection>
  );
}

import { type Language } from '@repo/contracts';
import { typeClasses } from '@repo/ui/type-classes';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { LanguageSwitch } from './language-switch';
import { MUTED_TEXT, PAGE_HEADING } from './text-classes';

export type LegalPageProps = {
  readonly title: string;
  readonly effectiveOn: string;
  readonly chooseLanguage: ((language: Language) => Promise<void>) | null;
  readonly children: ReactNode;
};

export type LegalSectionProps = {
  readonly heading: string;
  readonly paragraphs?: readonly ReactNode[];
  readonly items?: readonly string[];
  readonly closing?: readonly ReactNode[];
};

function Paragraphs({ paragraphs }: { readonly paragraphs: readonly ReactNode[] }): ReactNode {
  return paragraphs.map((paragraph, index) => (
    <p key={index} className={typeClasses.body}>
      {paragraph}
    </p>
  ));
}

export function LegalSection({ heading, paragraphs = [], items = [], closing = [] }: LegalSectionProps): ReactNode {
  return (
    <section className="flex flex-col gap-2">
      <h2 className={typeClasses.h2}>{heading}</h2>
      <Paragraphs paragraphs={paragraphs} />
      {items.length === 0 ? null : (
        <ul className={`list-disc pl-6 ${typeClasses.body}`}>
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
      <Paragraphs paragraphs={closing} />
    </section>
  );
}

export function LegalPage({ title, effectiveOn, chooseLanguage, children }: LegalPageProps): ReactNode {
  const t = useTranslations('legalPage');
  const format = useFormatter();
  return (
    <div className="flex min-h-screen flex-col items-center gap-6 bg-ground p-4 wide:p-8">
      <main className="flex w-full max-w-3xl flex-col gap-6">
        <header className="flex flex-col gap-1">
          <h1 className={PAGE_HEADING}>{title}</h1>
          <p className={MUTED_TEXT}>
            <time dateTime={effectiveOn}>
              {t('effective', {
                date: format.dateTime(new Date(effectiveOn), { dateStyle: 'long', timeZone: 'UTC' }),
              })}
            </time>
          </p>
        </header>
        {children}
      </main>
      {chooseLanguage === null ? null : <LanguageSwitch action={chooseLanguage} />}
    </div>
  );
}

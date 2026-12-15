import { GoogleMark, Logo, SIGN_IN_CARD } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { type Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import Link from 'next/link';
import { type ReactNode } from 'react';
import { LanguageSwitch } from '../../../components/language-switch';
import { DANGER_TEXT, LINK, MUTED_TEXT } from '../../../components/text-classes';
import { TestSignInForm } from '../../../components/test-sign-in-form';
import { createContext } from '../../../server/context';
import { returnPath } from '../../../server/return-path';
import { createCaller } from '../../../server/root-router';
import { chooseLanguage, signInWithTestIdentifier } from './actions';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return { title: t('signInPage.title') };
}

type SignInPageProps = {
  readonly searchParams: Promise<Readonly<Record<string, string | string[] | undefined>>>;
};

export default async function SignInPage({ searchParams }: SignInPageProps): Promise<ReactNode> {
  const query = await searchParams;
  const t = await getTranslations();
  const returnTo = returnPath(query['returnTo']);
  const caller = createCaller(await createContext());
  const testSignInOffered = await caller.auth.testSignInOffered();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-4 wide:p-8">
      <div className={`flex w-full flex-col gap-6 ${SIGN_IN_CARD} px-5 py-7 wide:w-100 wide:px-10 wide:py-10`}>
        <div className="flex justify-center">
          <Logo variant="stacked" tone="color" name={t('app.name')} height={112} />
        </div>
        <h1 className={`mt-2 text-center ${typeClasses.h2}`}>{t('signInPage.title')}</h1>
        {query['error'] === undefined ? null : (
          <p role="alert" className={`text-center ${DANGER_TEXT}`}>
            {t('signInPage.failed')}
          </p>
        )}
        <a
          href={`/sign-in/google?${new URLSearchParams({ returnTo }).toString()}`}
          className={`flex h-10 items-center justify-center gap-2.5 rounded-control border border-border-google bg-surface px-4 ${typeClasses['body-sm']} font-semibold text-text`}
        >
          <GoogleMark />
          {t('signInPage.google')}
        </a>
        {testSignInOffered ? (
          <div className="border-t border-dashed border-border pt-5">
            <TestSignInForm returnTo={returnTo} action={signInWithTestIdentifier} />
          </div>
        ) : null}
      </div>
      <p className={`max-w-100 text-center ${MUTED_TEXT}`}>
        {t.rich('signInPage.agreement', {
          terms: (chunks) => (
            <Link href="/terms" className={LINK}>
              {chunks}
            </Link>
          ),
          privacy: (chunks) => (
            <Link href="/privacy" className={LINK}>
              {chunks}
            </Link>
          ),
        })}
      </p>
      <LanguageSwitch action={chooseLanguage} />
    </main>
  );
}

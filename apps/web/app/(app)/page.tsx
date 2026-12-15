import { redirect } from 'next/navigation';
import { type ReactNode } from 'react';
import { LandingPage } from '../../components/landing-page';
import { SIGNED_IN_HOME } from '../../server/return-path';
import { isSignedIn } from '../../server/signed-in-read-request';
import { chooseLanguage } from './sign-in/actions';

export const dynamic = 'force-dynamic';

export default async function HomePage(): Promise<ReactNode> {
  if (await isSignedIn()) {
    redirect(SIGNED_IN_HOME);
  }

  return <LandingPage chooseLanguage={chooseLanguage} />;
}

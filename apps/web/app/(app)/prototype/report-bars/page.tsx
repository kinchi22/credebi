import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { ReportBarsPrototype } from './report-bars-prototype';

export const dynamic = 'force-dynamic';

export default function PrototypePage(): ReactNode {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }
  return (
    <Suspense>
      <ReportBarsPrototype />
    </Suspense>
  );
}

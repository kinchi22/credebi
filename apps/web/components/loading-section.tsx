import { Suspense, type ReactNode } from 'react';
import { SectionErrorBoundary } from './section-error-boundary';

export type LoadingSectionProps = {
  readonly name: string;
  readonly skeleton: ReactNode;
  readonly children: ReactNode;
  readonly recoversOnServerRender?: boolean;
};

export function LoadingSection({
  name,
  skeleton,
  children,
  recoversOnServerRender = false,
}: LoadingSectionProps): ReactNode {
  return (
    <SectionErrorBoundary name={name} serverRender={recoversOnServerRender ? {} : undefined}>
      <Suspense fallback={skeleton}>{children}</Suspense>
    </SectionErrorBoundary>
  );
}

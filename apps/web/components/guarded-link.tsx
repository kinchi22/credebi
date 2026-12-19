'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ComponentProps, type ReactNode } from 'react';
import { useLeaveGuard } from './leave-guard';
import { leavesTo, staysInThisTab } from './link-click';

export type GuardedLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & {
  readonly href: string;
  readonly opener?: (() => HTMLElement | null) | undefined;
};

export function GuardedLink({ href, opener, onClick, ...rest }: GuardedLinkProps): ReactNode {
  const guard = useLeaveGuard();
  const router = useRouter();

  return (
    <Link
      {...rest}
      href={href}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !staysInThisTab(event) || !leavesTo(href, window.location.href)) {
          return;
        }
        const link = event.currentTarget;
        const held = guard.hold(opener ?? (() => link), () => {
          router.push(href);
        });
        if (held) {
          event.preventDefault();
        }
      }}
    />
  );
}

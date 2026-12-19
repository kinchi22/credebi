'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, type ComponentProps, type ReactNode } from 'react';
import { useLeaveGuard } from './leave-guard';
import { leavesTo } from './link-click';

export type GuardedLinkProps = Omit<ComponentProps<typeof Link>, 'href' | 'replace' | 'scroll' | 'ref' | 'onNavigate'> & {
  readonly href: string;
  readonly opener?: (() => HTMLElement | null) | undefined;
};

export function GuardedLink({ href, opener, ...rest }: GuardedLinkProps): ReactNode {
  const guard = useLeaveGuard();
  const router = useRouter();
  const link = useRef<HTMLAnchorElement>(null);

  return (
    <Link
      {...rest}
      ref={link}
      href={href}
      onNavigate={(event) => {
        if (!leavesTo(href, window.location.href)) {
          return;
        }
        const held = guard.hold(opener ?? (() => link.current), () => {
          router.push(href);
        });
        if (held) {
          event.preventDefault();
        }
      }}
    />
  );
}

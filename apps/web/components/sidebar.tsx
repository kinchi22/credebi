'use client';

import { useTranslations } from 'next-intl';
import {
  AxisLineIcon,
  BarsLineIcon,
  BudgetIcon,
  ChatIcon,
  EnvelopeIcon,
  GearIcon,
  Logo,
  MenuIcon,
  ScaleIcon,
  SearchIcon,
  SignOutIcon,
  SquarePenIcon,
  StatementIcon,
} from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { usePathname } from 'next/navigation';
import {
  Fragment,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useId,
  useRef,
} from 'react';
import { BUDGET_PATH, BUDGET_PLAN_PATH } from '../server/return-path';
import { ON_DARK_FOCUS, QUIET_ON_DARK } from './control-classes';
import { GuardedLink } from './guarded-link';
import { useLeaveGuard } from './leave-guard';
import { SIGNED_IN_PAGES } from './signed-in-pages';
import { TOP_BAR_HEIGHT, TOP_BAR_TIMING } from './top-bar-classes';
import { useModalDialog } from './use-modal-dialog';
import { useTopBarShown } from './use-top-bar-shown';

export type SidebarProps = {
  readonly signOut: () => Promise<void>;
};

type SidebarNavProps = SidebarProps & {
  readonly className: string;
  readonly focusTarget?: RefObject<HTMLElement | null>;
  readonly onFollow?: (event: MouseEvent) => void;
  readonly opener?: (() => HTMLElement | null) | undefined;
};

type SidebarLink = (typeof LINK_GROUPS)[number][number] | (typeof FOOT_LINKS)[number];

const LINK_GROUPS = [
  [
    { ...SIGNED_IN_PAGES.entries, icon: <SquarePenIcon /> },
    { ...SIGNED_IN_PAGES.entry_search, icon: <SearchIcon size={18} /> },
    { ...SIGNED_IN_PAGES.assistant, icon: <ChatIcon /> },
  ],
  [
    { ...SIGNED_IN_PAGES.income_statement, icon: <StatementIcon /> },
    { ...SIGNED_IN_PAGES.income_statement_trend, icon: <BarsLineIcon /> },
    { ...SIGNED_IN_PAGES.budget, icon: <BudgetIcon /> },
  ],
  [
    { ...SIGNED_IN_PAGES.assets_and_liabilities, icon: <ScaleIcon /> },
    { ...SIGNED_IN_PAGES.assets_and_liabilities_trend, icon: <AxisLineIcon /> },
  ],
] as const;

const FOOT_LINKS = [
  { ...SIGNED_IN_PAGES.settings, icon: <GearIcon /> },
  { ...SIGNED_IN_PAGES.contact, icon: <EnvelopeIcon /> },
] as const;

const LOGO_HEIGHT = 40;
const BAR_LOGO_HEIGHT = 32;

const SIDEBAR_ITEM = `relative flex items-center gap-2.5 rounded-control px-2.5 py-2 focus-visible:z-10 ${ON_DARK_FOCUS}`;
const ACTIVE_LINK = `${SIDEBAR_ITEM} bg-ground-dark-raised font-medium text-text-on-dark`;
const IDLE_LINK = `${SIDEBAR_ITEM} ${QUIET_ON_DARK}`;
const LINK_LIST = 'flex flex-col gap-0.5';
const SEPARATED = 'border-t border-ground-dark-raised pt-3';
const QUIET_BUTTON = `${SIDEBAR_ITEM} w-full ${typeClasses['body-sm']} ${QUIET_ON_DARK}`;
const ICON_BUTTON = `-ml-2 inline-flex size-10 items-center justify-center rounded-control text-text-on-dark ${ON_DARK_FOCUS}`;
const SIDEBAR = 'flex-col gap-7 bg-ground-dark px-3 pt-5 pb-4 text-text-on-dark';
const WIDE_SIDEBAR = `hidden ${SIDEBAR} wide:sticky wide:top-0 wide:flex wide:h-screen wide:w-58 wide:shrink-0 wide:overflow-y-auto`;
const TOP_BAR = `fixed inset-x-0 top-0 z-20 flex ${TOP_BAR_HEIGHT} items-center gap-2 bg-ground-dark px-4 transition-transform ${TOP_BAR_TIMING}`;

function SidebarNav({ signOut, className, focusTarget, onFollow, opener }: SidebarNavProps): ReactNode {
  const t = useTranslations();
  const guard = useLeaveGuard();
  const signOutButton = useRef<HTMLButtonElement>(null);
  const signOutForm = useRef<HTMLFormElement>(null);
  const confirmedSignOut = useRef(false);
  const pathname = usePathname();

  const renderLink = (link: SidebarLink): ReactNode => {
    const current = link.href === pathname || (link.href === BUDGET_PATH && pathname === BUDGET_PLAN_PATH);
    return (
      <GuardedLink
        href={link.href}
        opener={opener}
        aria-current={current ? 'page' : undefined}
        className={current ? ACTIVE_LINK : IDLE_LINK}
        onClick={(event) => {
          onFollow?.(event);
        }}
      >
        <span className={current ? 'flex text-accent' : 'flex'}>{link.icon}</span>
        {t(link.label)}
      </GuardedLink>
    );
  };

  return (
    <nav
      ref={focusTarget}
      tabIndex={focusTarget === undefined ? undefined : -1}
      aria-label={t('sidebar.ariaLabel')}
      className={className}
    >
      <span className="flex px-2">
        <Logo variant="horizontal" tone="reverse" name={t('app.name')} height={LOGO_HEIGHT} />
      </span>
      <div className={`flex flex-1 flex-col gap-3 ${typeClasses['body-sm']}`}>
        {LINK_GROUPS.map((group, index) => (
          <ul key={group[0].href} className={index === 0 ? LINK_LIST : `${LINK_LIST} ${SEPARATED}`}>
            {group.map((link) => (
              <li key={link.href}>{renderLink(link)}</li>
            ))}
          </ul>
        ))}
        <div className={`mt-auto ${LINK_LIST} ${SEPARATED}`}>
          {FOOT_LINKS.map((link) => (
            <Fragment key={link.href}>{renderLink(link)}</Fragment>
          ))}
          <form
            ref={signOutForm}
            action={signOut}
            onSubmit={(event) => {
              if (confirmedSignOut.current) {
                confirmedSignOut.current = false;
                return;
              }
              const held = guard.hold(opener ?? (() => signOutButton.current), () => {
                confirmedSignOut.current = true;
                signOutForm.current?.requestSubmit();
              });
              if (held) {
                event.preventDefault();
              }
            }}
          >
            <button ref={signOutButton} type="submit" className={QUIET_BUTTON}>
              <SignOutIcon />
              {t('sidebar.signOut')}
            </button>
          </form>
        </div>
      </div>
    </nav>
  );
}

export function Sidebar({ signOut }: SidebarProps): ReactNode {
  const t = useTranslations();
  const drawerId = useId();
  const drawer = useModalDialog();
  const drawerNav = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const topBarRef = useRef<HTMLDivElement>(null);
  const topBar = useTopBarShown(topBarRef);

  return (
    <>
      <div className={`${TOP_BAR_HEIGHT} shrink-0 wide:hidden`}>
        <div
          ref={topBarRef}
          data-top-bar={topBar.shown ? 'shown' : 'hidden'}
          onFocus={topBar.show}
          className={`${TOP_BAR} ${topBar.shown ? 'translate-y-0' : '-translate-y-full'}`}
        >
          <button
            ref={menuButton}
            type="button"
            aria-label={t('sidebar.menu')}
            aria-expanded={drawer.open}
            aria-controls={drawerId}
            onClick={(event) => {
              drawer.show(event.currentTarget);
              drawerNav.current?.focus();
            }}
            className={ICON_BUTTON}
          >
            <MenuIcon />
          </button>
          <span className={drawer.open ? 'invisible' : undefined}>
            <Logo variant="horizontal" tone="reverse" name={t('app.name')} height={BAR_LOGO_HEIGHT} />
          </span>
        </div>
      </div>
      <SidebarNav signOut={signOut} className={WIDE_SIDEBAR} />
      <dialog
        {...drawer.dialogProps}
        id={drawerId}
        onClick={drawer.closeOnScrim}
        className="m-0 h-full max-h-none w-64 max-w-[calc(100%-3rem)] rounded-r-panel border-0 bg-ground-dark p-0 backdrop:bg-ground-dark/60"
      >
        <SidebarNav
          signOut={signOut}
          className={`flex h-full ${SIDEBAR} overflow-y-auto ${ON_DARK_FOCUS}`}
          focusTarget={drawerNav}
          onFollow={drawer.closeAfterClick}
          opener={() => {
            drawer.close();
            return menuButton.current;
          }}
        />
      </dialog>
    </>
  );
}

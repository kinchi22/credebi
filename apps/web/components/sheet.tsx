'use client';

import { typeClasses } from '@repo/ui/type-classes';
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ACROSS_STEPS } from './roving-focus';
import { heightEases, slideFrames, slideFrom, swipeTarget, type SwipePoint } from './sheet-swipe';
import { panelIdOf, tabIdOf } from './sheet-tab-ids';

type SheetTabsIdentity<Tab extends string> = {
  readonly tabs: readonly Tab[];
  readonly shown: Tab;
  readonly onShow: (tab: Tab) => void;
  readonly tabId: (tab: Tab) => string;
  readonly panelId: (tab: Tab) => string;
};

type SheetAreaIdentity<Tab extends string> = Omit<SheetTabsIdentity<Tab>, 'panelId'> & {
  readonly leaving: Tab | undefined;
  readonly onSettled: () => void;
};

type SheetPanelProps = {
  readonly id: string;
  readonly role: 'tabpanel';
  readonly 'aria-labelledby': string;
  readonly inert: boolean;
};

type SheetTabsKit<Tab extends string> = {
  readonly strip: SheetTabsIdentity<Tab>;
  readonly area: SheetAreaIdentity<Tab>;
  readonly panel: (tab: Tab) => SheetPanelProps;
  readonly visible: (tab: Tab) => boolean;
};

type SheetTabsConfig<Tab extends string> = {
  readonly tabs: readonly Tab[];
  readonly shown: Tab;
  readonly onShow: (tab: Tab) => void;
  readonly idBase: string;
};

export function useSheetTabs<Tab extends string>({
  tabs,
  shown,
  onShow,
  idBase,
}: SheetTabsConfig<Tab>): SheetTabsKit<Tab> {
  const [after, setAfter] = useState(shown);
  const [leaving, setLeaving] = useState<Tab | undefined>(undefined);
  if (after !== shown) {
    setAfter(shown);
    setLeaving(after);
  }
  const identity: SheetTabsIdentity<Tab> = {
    tabs,
    shown,
    onShow,
    tabId: (tab) => tabIdOf(idBase, tab),
    panelId: (tab) => panelIdOf(idBase, tab),
  };
  return {
    strip: identity,
    area: {
      tabs,
      shown,
      onShow,
      tabId: identity.tabId,
      leaving,
      onSettled: () => {
        setLeaving(undefined);
      },
    },
    panel: (tab) => ({
      id: identity.panelId(tab),
      role: 'tabpanel',
      'aria-labelledby': identity.tabId(tab),
      inert: leaving === tab,
    }),
    visible: (tab) => shown === tab || leaving === tab,
  };
}

type SheetTabsProps<Tab extends string> = SheetTabsIdentity<Tab> & {
  readonly label: (tab: Tab) => string;
} & TabsLookProps<Tab>;

export type TabsLook = {
  readonly strip: string;
  readonly idle: string;
  readonly shown: string;
};

type TabsLookProps<Tab extends string> =
  | { readonly shownTone?: (tab: Tab) => string; readonly look?: undefined }
  | { readonly look: TabsLook; readonly shownTone?: undefined };

const TAB = `flex-1 border-b-2 py-3 ${typeClasses['body-sm']}`;
const IDLE_TAB = `${TAB} border-border text-text-muted`;
const ACCENT_TONE = 'border-accent text-accent-text';
const shownTab = (tone: string): string => `${TAB} ${tone} font-semibold`;
const SHEET_STRIP = 'flex shrink-0 bg-surface';

export type SheetBarProps = {
  readonly titleId: string;
  readonly title: string;
  readonly children: ReactNode;
};

export function SheetBar({ titleId, title, children }: SheetBarProps): ReactNode {
  return (
    <div className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface px-4">
      <h2 id={titleId} className={`${typeClasses.body} font-semibold`}>
        {title}
      </h2>
      {children}
    </div>
  );
}

export function SheetTabs<Tab extends string>({
  tabs,
  shown,
  onShow,
  tabId,
  panelId,
  label,
  shownTone,
  look,
}: SheetTabsProps<Tab>): ReactNode {
  const buttons = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number): void => {
    const step = ACROSS_STEPS[event.key];
    const next = step === undefined ? undefined : tabs[step(index, tabs.length)];
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    onShow(next);
    buttons.current[next]?.focus();
  };

  return (
    <div role="tablist" className={look?.strip ?? SHEET_STRIP}>
      {tabs.map((tab, index) => (
        <button
          key={tab}
          id={tabId(tab)}
          ref={(element) => {
            buttons.current[tab] = element;
          }}
          type="button"
          role="tab"
          aria-selected={shown === tab}
          aria-controls={panelId(tab)}
          tabIndex={shown === tab ? 0 : -1}
          onClick={() => {
            onShow(tab);
          }}
          onKeyDown={(event) => {
            move(event, index);
          }}
          className={
            shown === tab
              ? (look?.shown ?? shownTab(shownTone?.(tab) ?? ACCENT_TONE))
              : (look?.idle ?? IDLE_TAB)
          }
        >
          {label(tab)}
        </button>
      ))}
    </div>
  );
}

const CLICK_AFTER_SWIPE_MS = 500;

const SLIDE_MS = 200;

const SLIDE_EASING = 'ease-out';

const NON_TEXT_INPUTS = ['radio', 'checkbox', 'button', 'submit', 'reset', 'image', 'file', 'range', 'color']
  .map((type) => `[type="${type}"]`)
  .join(', ');

const TEXT_ENTRY = `textarea, [contenteditable], input:not(${NON_TEXT_INPUTS})`;

type Press = {
  readonly pointerId: number;
  readonly pointerType: string;
  readonly start: SwipePoint;
};

type Settle = {
  readonly end: (commit?: () => void) => void;
};

type SheetPanelsProps<Tab extends string> = SheetAreaIdentity<Tab> & {
  readonly className?: string;
  readonly children: ReactNode;
};

const CONTROLS = 'button, a, input, select, textarea, label, summary, [role="tab"], [role="button"]';

const controlAt = (target: EventTarget): Element | null =>
  target instanceof Element ? target.closest(CONTROLS) : null;

function swallowStrayClicks(pressed: Element | null): () => void {
  let timer: number | undefined;
  const swallow = (event: Event): void => {
    if (!(event.target instanceof Node) || pressed === null || !pressed.contains(event.target)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const expire = (): void => {
    timer = window.setTimeout(dispose, CLICK_AFTER_SWIPE_MS);
  };
  function dispose(): void {
    window.clearTimeout(timer);
    window.removeEventListener('click', swallow, true);
    window.removeEventListener('pointerdown', dispose, true);
    window.removeEventListener('pointercancel', dispose, true);
    window.removeEventListener('pointerup', expire, true);
  }
  window.addEventListener('click', swallow, true);
  window.addEventListener('pointerdown', dispose, true);
  window.addEventListener('pointercancel', dispose, true);
  window.addEventListener('pointerup', expire, true);
  return dispose;
}

const SETTLING_STYLES = ['position', 'top', 'left', 'width', 'height'] as const;

export function SheetPanels<Tab extends string>({
  tabs,
  shown,
  onShow,
  tabId,
  leaving,
  onSettled,
  className,
  children,
}: SheetPanelsProps<Tab>): ReactNode {
  const panels = useRef<HTMLDivElement>(null);
  const handled = useRef<Tab | undefined>(undefined);
  const sheetWasOpen = useRef(false);
  const settle = useRef<Settle | undefined>(undefined);
  const press = useRef<Press | undefined>(undefined);
  const swipedAt = useRef<number | undefined>(undefined);
  const strayClicks = useRef<(() => void) | undefined>(undefined);

  const stripShown = (): boolean => document.getElementById(tabId(shown))?.checkVisibility() === true;

  const panelOf = (tab: Tab): HTMLElement | null =>
    panels.current?.querySelector<HTMLElement>(`[role="tabpanel"][aria-labelledby="${tabId(tab)}"]`) ?? null;

  useLayoutEffect(() => {
    const wasOpen = sheetWasOpen.current;
    const sheet = panels.current?.closest('dialog');
    sheetWasOpen.current = sheet === null || sheet === undefined || sheet.open;
    if (leaving === undefined || handled.current === shown) {
      return;
    }
    handled.current = shown;
    settle.current?.end();
    const from = slideFrom(tabs.indexOf(leaving), tabs.indexOf(shown));
    const area = panels.current;
    const incoming = panelOf(shown);
    const outgoing = panelOf(leaving);
    if (
      from === undefined ||
      !wasOpen ||
      !stripShown() ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      area === null ||
      incoming === null ||
      outgoing === null
    ) {
      onSettled();
      return;
    }
    incoming.style.display = 'none';
    const heightBefore = area.getBoundingClientRect().height;
    const outgoingHeight = outgoing.getBoundingClientRect().height;
    incoming.style.display = '';
    area.style.position = 'relative';
    outgoing.style.height = `${String(outgoingHeight)}px`;
    outgoing.style.position = 'absolute';
    outgoing.style.top = '0';
    outgoing.style.left = '0';
    outgoing.style.width = '100%';
    const heightAfter = area.getBoundingClientRect().height;
    const eases = heightEases(heightBefore, heightAfter);
    area.style.overflow = eases ? 'clip' : '';
    area.style.overflowX = 'clip';
    const frames = slideFrames(from);
    const timing = { duration: SLIDE_MS, easing: SLIDE_EASING };
    const moving = outgoing.animate([...frames.outgoing], { ...timing, fill: 'forwards' });
    const animations = [incoming.animate([...frames.incoming], timing), moving];
    if (eases) {
      animations.push(
        area.animate([{ height: `${String(heightBefore)}px` }, { height: `${String(heightAfter)}px` }], timing),
      );
    }
    const record: Settle = {
      end: (commit) => {
        if (settle.current !== record) {
          return;
        }
        settle.current = undefined;
        commit?.();
        for (const animation of animations) {
          animation.cancel();
        }
        for (const property of SETTLING_STYLES) {
          outgoing.style.removeProperty(property);
        }
        area.style.removeProperty('position');
        area.style.removeProperty('overflow');
        area.style.removeProperty('overflow-x');
      },
    };
    settle.current = record;
    moving.onfinish = () => {
      record.end(() => {
        flushSync(onSettled);
      });
    };
  });

  const begin = (event: PointerEvent<HTMLDivElement>): void => {
    const finishing = settle.current !== undefined;
    settle.current?.end(onSettled);
    strayClicks.current?.();
    strayClicks.current = finishing ? swallowStrayClicks(controlAt(event.target)) : undefined;
    swipedAt.current = undefined;
    const startsInTextEntry = event.target instanceof Element && event.target.closest(TEXT_ENTRY) !== null;
    press.current =
      startsInTextEntry || !event.isPrimary || !stripShown()
        ? undefined
        : {
            pointerId: event.pointerId,
            pointerType: event.pointerType,
            start: { x: event.clientX, y: event.clientY },
          };
  };

  const end = (event: PointerEvent<HTMLDivElement>): void => {
    const current = press.current;
    press.current = undefined;
    if (current?.pointerId !== event.pointerId) {
      return;
    }
    const target = swipeTarget({
      start: current.start,
      end: { x: event.clientX, y: event.clientY },
      screenWidth: window.innerWidth,
      pointerType: current.pointerType,
      tabCount: tabs.length,
      shownIndex: tabs.indexOf(shown),
    });
    const next = target === undefined ? undefined : tabs[target];
    if (next !== undefined) {
      swipedAt.current = event.timeStamp;
      onShow(next);
    }
  };

  const swallowClick = (event: MouseEvent<HTMLDivElement>): void => {
    const at = swipedAt.current;
    swipedAt.current = undefined;
    if (at !== undefined && event.timeStamp - at < CLICK_AFTER_SWIPE_MS) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <div
      ref={panels}
      onPointerDown={begin}
      onPointerUp={end}
      onPointerCancel={() => {
        press.current = undefined;
      }}
      onClickCapture={swallowClick}
      className={`touch-pan-y ${className ?? ''}`}
    >
      {children}
    </div>
  );
}

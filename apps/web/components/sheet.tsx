'use client';

import { typeClasses } from '@repo/ui/type-classes';
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { ACROSS_STEPS } from './roving-focus';
import {
  dragMayStart,
  dragPosition,
  heightEases,
  lockOf,
  neighbourAt,
  releaseOf,
  returnTravel,
  sampled,
  settleFrames,
  slideFrom,
  switchTravel,
  velocityOf,
  type Lock,
  type Sample,
  type SlideSide,
  type SwipePoint,
  type Travel,
} from './sheet-swipe';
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
  readonly revealed: Tab | undefined;
  readonly onReveal: (tab: Tab | undefined) => void;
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
  readonly revealed: Tab | undefined;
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
  const [revealed, setRevealed] = useState<Tab | undefined>(undefined);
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
      revealed,
      onReveal: setRevealed,
      onSettled: () => {
        setLeaving(undefined);
        setRevealed(undefined);
      },
    },
    panel: (tab) => ({
      id: identity.panelId(tab),
      role: 'tabpanel',
      'aria-labelledby': identity.tabId(tab),
      inert: leaving === tab || (revealed === tab && shown !== tab),
    }),
    visible: (tab) => shown === tab || leaving === tab || (revealed === tab && leaving === undefined),
    revealed,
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

const KEEPS_ITS_DRAG = `${TEXT_ENTRY}, [data-own-drag]`;

type Gesture = {
  readonly pointerId: number;
  readonly start: SwipePoint;
  readonly lock: Lock;
  readonly origin: SwipePoint;
  readonly samples: readonly Sample[];
};

type Dragged = {
  readonly area: HTMLElement;
  readonly shown: HTMLElement;
  neighbour: HTMLElement | undefined;
  offset: number;
  towards: SlideSide;
};

type Track = Travel & {
  readonly element: HTMLElement;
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

const touchOwns = (event: Event, keyedSince: boolean): boolean =>
  event instanceof PointerEvent ? event.pointerType === 'touch' : !keyedSince;

function swallowStrayClicks(pressed: Element | null): () => void {
  let timer: number | undefined;
  let keyed = false;
  const swallow = (event: Event): void => {
    const elsewhere = !(event.target instanceof Node) || pressed === null || !pressed.contains(event.target);
    if (elsewhere && touchOwns(event, keyed)) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
  const key = (): void => {
    keyed = true;
  };
  const expire = (): void => {
    timer = window.setTimeout(dispose, CLICK_AFTER_SWIPE_MS);
  };
  function dispose(): void {
    window.clearTimeout(timer);
    window.removeEventListener('click', swallow, true);
    window.removeEventListener('keydown', key, true);
    window.removeEventListener('pointerdown', dispose, true);
    window.removeEventListener('pointercancel', dispose, true);
    window.removeEventListener('pointerup', expire, true);
  }
  window.addEventListener('click', swallow, true);
  window.addEventListener('keydown', key, true);
  window.addEventListener('pointerdown', dispose, true);
  window.addEventListener('pointercancel', dispose, true);
  window.addEventListener('pointerup', expire, true);
  return dispose;
}

const SETTLING_STYLES = ['position', 'top', 'left', 'width', 'height'] as const;

const dropPin = (element: HTMLElement): void => {
  for (const property of SETTLING_STYLES) {
    element.style.removeProperty(property);
  }
};

const reducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const slide = (track: Track): Animation => {
  track.element.style.removeProperty('transform');
  return track.element.animate([...settleFrames(track)], {
    duration: SLIDE_MS,
    easing: SLIDE_EASING,
    fill: 'forwards',
  });
};

export function SheetPanels<Tab extends string>({
  tabs,
  shown,
  onShow,
  tabId,
  leaving,
  revealed,
  onReveal,
  onSettled,
  className,
  children,
}: SheetPanelsProps<Tab>): ReactNode {
  const panels = useRef<HTMLDivElement>(null);
  const handled = useRef<Tab | undefined>(undefined);
  const sheetWasOpen = useRef(false);
  const settle = useRef<Settle | undefined>(undefined);
  const gesture = useRef<Gesture | undefined>(undefined);
  const releasing = useRef(false);
  const secondTouch = useRef<((event: globalThis.PointerEvent) => void) | undefined>(undefined);
  const dragged = useRef<Dragged | undefined>(undefined);
  const draggedAt = useRef<number | undefined>(undefined);
  const keyedAt = useRef<number | undefined>(undefined);
  const strayClicks = useRef<(() => void) | undefined>(undefined);

  const stripShown = (): boolean => document.getElementById(tabId(shown))?.checkVisibility() === true;

  const panelOf = (tab: Tab): HTMLElement | null =>
    panels.current?.querySelector<HTMLElement>(`[role="tabpanel"][aria-labelledby="${tabId(tab)}"]`) ?? null;

  const areaWidth = (): number => panels.current?.getBoundingClientRect().width ?? 0;

  const letGoOfNeighbour = (drag: Dragged): void => {
    if (drag.neighbour !== undefined) {
      drag.neighbour.style.removeProperty('transform');
      dropPin(drag.neighbour);
    }
    drag.neighbour = undefined;
  };

  const endDrag = (): void => {
    const drag = dragged.current;
    dragged.current = undefined;
    if (drag === undefined) {
      return;
    }
    letGoOfNeighbour(drag);
    drag.shown.style.removeProperty('transform');
    drag.area.style.removeProperty('position');
    drag.area.style.removeProperty('overflow');
  };

  const pinNeighbour = (drag: Dragged, neighbour: HTMLElement): void => {
    neighbour.style.position = 'absolute';
    neighbour.style.top = `${String(drag.shown.offsetTop)}px`;
    neighbour.style.left = `${String(drag.shown.offsetLeft)}px`;
    neighbour.style.width = `${String(drag.shown.offsetWidth)}px`;
    neighbour.style.height = `${String(Math.max(drag.shown.offsetHeight, drag.area.clientHeight - drag.shown.offsetTop))}px`;
    drag.neighbour = neighbour;
  };

  const paint = (drag: Dragged): void => {
    const width = areaWidth();
    drag.shown.style.transform = `translateX(${String(drag.offset)}px)`;
    if (drag.neighbour !== undefined) {
      drag.neighbour.style.transform = `translateX(${String(neighbourAt(drag.towards, drag.offset, width))}px)`;
    }
  };

  const startSettle = (animations: readonly Animation[], cleanup: () => void): void => {
    const [moving] = animations;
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
        cleanup();
      },
    };
    settle.current = record;
    if (moving === undefined) {
      record.end(onSettled);
      return;
    }
    moving.onfinish = () => {
      record.end(() => {
        flushSync(onSettled);
      });
    };
  };

  const finishGesture = (): void => {
    gesture.current = undefined;
    if (secondTouch.current !== undefined) {
      window.removeEventListener('pointerdown', secondTouch.current, true);
      secondTouch.current = undefined;
    }
  };

  const dialogClosed = (): boolean => panels.current?.closest('dialog')?.open === false;

  const abandon = (): void => {
    settle.current?.end(onSettled);
    endDrag();
    onSettled();
  };

  const settleBack = (): void => {
    const drag = dragged.current;
    if (drag === undefined) {
      return;
    }
    if (dialogClosed() || (drag.offset === 0 && drag.neighbour === undefined)) {
      abandon();
      return;
    }
    const travel = returnTravel(drag.towards, drag.offset, areaWidth());
    const tracks: Track[] = [{ element: drag.shown, ...travel.shown }];
    if (drag.neighbour !== undefined) {
      tracks.push({ element: drag.neighbour, ...travel.neighbour });
    }
    startSettle(tracks.map(slide), endDrag);
  };

  useLayoutEffect(() => {
    const wasOpen = sheetWasOpen.current;
    const sheet = panels.current?.closest('dialog');
    sheetWasOpen.current = sheet === null || sheet === undefined || sheet.open;
    const switching = leaving !== undefined && handled.current !== shown;
    const drag = dragged.current;
    if (!switching && drag !== undefined) {
      const wanted = revealed === undefined || revealed === shown ? null : panelOf(revealed);
      if (wanted !== (drag.neighbour ?? null)) {
        letGoOfNeighbour(drag);
        if (wanted !== null) {
          pinNeighbour(drag, wanted);
        }
      }
    }
    if (!switching) {
      return;
    }
    handled.current = shown;
    settle.current?.end();
    const offset = releasing.current ? (dragged.current?.offset ?? 0) : 0;
    if (!releasing.current) {
      finishGesture();
    }
    releasing.current = false;
    endDrag();
    const from = slideFrom(tabs.indexOf(leaving), tabs.indexOf(shown));
    const area = panels.current;
    const incoming = panelOf(shown);
    const outgoing = panelOf(leaving);
    if (
      from === undefined ||
      !wasOpen ||
      !stripShown() ||
      reducedMotion() ||
      area === null ||
      incoming === null ||
      outgoing === null
    ) {
      onSettled();
      return;
    }
    const travel = switchTravel(from, offset, areaWidth());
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
    const animations = [
      slide({ element: outgoing, ...travel.outgoing }),
      slide({ element: incoming, ...travel.incoming }),
    ];
    if (eases) {
      animations.push(
        area.animate([{ height: `${String(heightBefore)}px` }, { height: `${String(heightAfter)}px` }], {
          duration: SLIDE_MS,
          easing: SLIDE_EASING,
          fill: 'forwards',
        }),
      );
    }
    startSettle(animations, () => {
      dropPin(outgoing);
      area.style.removeProperty('position');
      area.style.removeProperty('overflow');
      area.style.removeProperty('overflow-x');
    });
  });

  useEffect(
    () => () => {
      if (secondTouch.current !== undefined) {
        window.removeEventListener('pointerdown', secondTouch.current, true);
      }
    },
    [],
  );

  useEffect(() => {
    const dialog = panels.current?.closest('dialog');
    if (dialog === null || dialog === undefined) {
      return;
    }
    const closed = (): void => {
      finishGesture();
      abandon();
    };
    dialog.addEventListener('close', closed);
    return () => {
      dialog.removeEventListener('close', closed);
    };
  });

  const begin = (event: PointerEvent<HTMLDivElement>): void => {
    if (gesture.current !== undefined || !event.isPrimary) {
      return;
    }
    const finishing = settle.current !== undefined;
    settle.current?.end(onSettled);
    strayClicks.current?.();
    strayClicks.current = finishing ? swallowStrayClicks(controlAt(event.target)) : undefined;
    draggedAt.current = undefined;
    const start = { x: event.clientX, y: event.clientY };
    const startsOnKeptDrag = event.target instanceof Element && event.target.closest(KEEPS_ITS_DRAG) !== null;
    const draggable =
      !startsOnKeptDrag &&
      stripShown() &&
      dragMayStart({ start, screenWidth: window.innerWidth, pointerType: event.pointerType });
    if (!draggable) {
      return;
    }
    const pointerId = event.pointerId;
    gesture.current = { pointerId, start, lock: 'pending', origin: start, samples: [{ at: event.timeStamp, x: start.x }] };
    secondTouch.current = (other) => {
      if (other.pointerType === 'touch' && other.pointerId !== pointerId) {
        finishGesture();
        settleBack();
      }
    };
    window.addEventListener('pointerdown', secondTouch.current, true);
  };

  const grab = (): void => {
    const area = panels.current;
    const grabbed = panelOf(shown);
    if (area === null || grabbed === null || reducedMotion()) {
      return;
    }
    area.style.position = 'relative';
    area.style.overflow = 'clip';
    dragged.current = { area, shown: grabbed, neighbour: undefined, offset: 0, towards: 'right' };
  };

  const follow = (raw: number): void => {
    const drag = dragged.current;
    if (drag === undefined) {
      return;
    }
    const index = tabs.indexOf(shown);
    const { offset, neighbour } = dragPosition({ raw, index, count: tabs.length, width: areaWidth() });
    const next = neighbour === undefined ? undefined : tabs[neighbour];
    if (next !== revealed) {
      flushSync(() => {
        onReveal(next);
      });
    }
    drag.offset = offset;
    drag.towards = neighbour === undefined || neighbour < index ? 'left' : 'right';
    paint(drag);
  };

  const move = (event: PointerEvent<HTMLDivElement>): void => {
    const current = gesture.current;
    if (current?.pointerId !== event.pointerId) {
      return;
    }
    const point = { x: event.clientX, y: event.clientY };
    const pending = current.lock === 'pending';
    const lock = pending ? lockOf(current.start, point) : current.lock;
    const origin = pending && lock === 'horizontal' ? point : current.origin;
    gesture.current = {
      ...current,
      lock,
      origin,
      samples: sampled(current.samples, { at: event.timeStamp, x: point.x }),
    };
    if (lock !== 'horizontal') {
      return;
    }
    if (pending) {
      grab();
    }
    follow(point.x - origin.x);
  };

  const end = (event: PointerEvent<HTMLDivElement>): void => {
    const current = gesture.current;
    if (current?.pointerId !== event.pointerId) {
      return;
    }
    finishGesture();
    if (current.lock !== 'horizontal') {
      return;
    }
    draggedAt.current = event.timeStamp;
    const index = tabs.indexOf(shown);
    const target = releaseOf({
      index,
      count: tabs.length,
      dx: event.clientX - current.start.x,
      velocity: velocityOf(sampled(current.samples, { at: event.timeStamp, x: event.clientX })),
      width: areaWidth(),
    });
    const next = tabs[target];
    if (target === index || next === undefined || dialogClosed()) {
      settleBack();
      return;
    }
    releasing.current = true;
    onShow(next);
  };

  const cancel = (event: PointerEvent<HTMLDivElement>): void => {
    if (gesture.current?.pointerId !== event.pointerId) {
      return;
    }
    finishGesture();
    settleBack();
  };

  const swallowClick = (event: MouseEvent<HTMLDivElement>): void => {
    const at = draggedAt.current;
    if (at === undefined || event.timeStamp - at >= CLICK_AFTER_SWIPE_MS) {
      return;
    }
    const keyed = keyedAt.current !== undefined && keyedAt.current > at;
    if (touchOwns(event.nativeEvent, keyed)) {
      draggedAt.current = undefined;
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <div
      ref={panels}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={cancel}
      onKeyDownCapture={(event) => {
        keyedAt.current = event.timeStamp;
      }}
      onClickCapture={swallowClick}
      className={`touch-pan-y ${className ?? ''}`}
    >
      {children}
    </div>
  );
}

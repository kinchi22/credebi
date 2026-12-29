'use client';

import { createPortal } from 'react-dom';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { anchorNameOf, anchoredBelow, setAnchor } from './anchor';
import { CloseButton } from './close-button';
import { POPOVER_FRAME } from './control-classes';
import { SheetBar } from './sheet';
import { useDismissOutside, type Containing } from './use-dismiss-outside';
import { useModalDialog, type ModalDialog } from './use-modal-dialog';
import { useWide, WIDE_QUERY } from './use-wide';

const FLOATING_SHEET = 'fixed inset-x-0 bottom-0 z-20';
const UNDER_OR_ABOVE = 'flip-inline, flip-block, flip-block flip-inline';
const OR_AT_THE_VIEWPORT_FOOT = `${UNDER_OR_ABOVE}, --viewport-foot, --viewport-foot flip-inline`;

export type PickerSurface = {
  readonly bindTrigger: (element: HTMLButtonElement | null) => void;
  readonly bindPopover: (element: HTMLElement | null) => void;
  readonly anchorName: string;
  readonly sheet: ModalDialog;
  readonly floating: boolean;
  readonly popoverStart: string | undefined;
  readonly sheetStart: string | undefined;
  readonly controls: string;
  readonly titleId: string;
  readonly expanded: boolean;
  readonly open: (opener: HTMLButtonElement, start: string | undefined) => void;
  readonly finish: () => void;
  readonly bindRoot: (element: HTMLDivElement | null) => void;
  readonly rootProps: {
    readonly onBlur: (event: FocusEvent<HTMLDivElement>) => void;
    readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  };
};

function useClosedWhenNarrow(close: () => void): void {
  useEffect(() => {
    const wide = window.matchMedia(WIDE_QUERY);
    const closeWhenNarrow = (): void => {
      if (!wide.matches) close();
    };
    wide.addEventListener('change', closeWhenNarrow);
    return () => {
      wide.removeEventListener('change', closeWhenNarrow);
    };
  }, [close]);
}

export type PickerSurfaceOptions = {
  readonly floating: boolean;
};

const ANCHORED: PickerSurfaceOptions = { floating: false };

export function usePickerSurface({ floating }: PickerSurfaceOptions = ANCHORED): PickerSurface {
  const wide = useWide();
  const sheet = useModalDialog({ closesWhenWide: true, modal: !floating });
  const trigger = useRef<HTMLButtonElement | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const controls = useId();
  const anchorName = anchorNameOf(controls);
  const anchorTo = useCallback(
    (element: HTMLElement | null, anchored: boolean): void => {
      if (anchored) {
        setAnchor(element, anchorName);
      }
    },
    [anchorName],
  );
  const bindTrigger = useCallback(
    (element: HTMLButtonElement | null): void => {
      trigger.current = element;
      anchorTo(element, floating);
    },
    [floating, anchorTo],
  );
  const popover = useRef<HTMLElement | null>(null);
  const bindPopover = useCallback((element: HTMLElement | null): void => {
    popover.current = element;
  }, []);
  const [rootElement, setRootElement] = useState<HTMLDivElement | null>(null);
  const bindRoot = useCallback(
    (element: HTMLDivElement | null): void => {
      setRootElement(element);
      anchorTo(element, !floating);
    },
    [floating, anchorTo],
  );
  useLayoutEffect(() => {
    root.current = rootElement;
  }, [rootElement]);
  const [popoverStart, setPopoverStart] = useState<string>();
  const [sheetStart, setSheetStart] = useState<string>();
  const popoverOpen = popoverStart !== undefined;

  const closePopover = useCallback((): void => {
    setPopoverStart(undefined);
  }, []);

  const closeSheet = sheet.close;
  const dismissOutside = useCallback((): void => {
    closePopover();
    if (!floating) {
      return;
    }
    closeSheet();
    setTimeout(() => {
      if (document.activeElement === null || document.activeElement === document.body) {
        trigger.current?.focus();
      }
    }, 0);
  }, [closePopover, closeSheet, floating]);

  const [together] = useState<{ readonly current: Containing }>(() => ({
    current: {
      contains: (node) => root.current?.contains(node) === true || popover.current?.contains(node) === true,
      anchor: () => trigger.current,
    },
  }));

  useDismissOutside(popoverOpen || (floating && sheet.open), together, dismissOutside);
  useClosedWhenNarrow(closePopover);

  const open = (opener: HTMLButtonElement, start: string | undefined): void => {
    if (popoverOpen || start === undefined) {
      closePopover();
      return;
    }
    if (floating && sheet.open) {
      sheet.close();
      return;
    }
    if (wide) {
      setPopoverStart(start);
    } else if (sheet.show(opener)) {
      setSheetStart(start);
    }
  };

  const finish = (): void => {
    if (popoverOpen) {
      closePopover();
      trigger.current?.focus();
    } else {
      sheet.close();
    }
  };

  const closeOnEscape = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape') {
      return;
    }
    if (popoverOpen) {
      event.preventDefault();
      event.stopPropagation();
      closePopover();
      trigger.current?.focus();
    } else if (floating && sheet.open) {
      event.preventDefault();
      event.stopPropagation();
      sheet.close();
    }
  };

  const closeWhenFocusLeaves = (event: FocusEvent<HTMLDivElement>): void => {
    const target = event.relatedTarget;
    if (target !== null && !event.currentTarget.contains(target) && popover.current?.contains(target) !== true) {
      closePopover();
    }
  };

  return {
    bindTrigger,
    bindPopover,
    anchorName,
    sheet,
    floating,
    popoverStart,
    sheetStart,
    controls,
    titleId: `${controls}-title`,
    expanded: popoverOpen || sheet.open,
    open,
    finish,
    bindRoot,
    rootProps: { onBlur: closeWhenFocusLeaves, onKeyDown: closeOnEscape },
  };
}

const FOCUSABLE = 'button:not(:disabled):not([tabindex="-1"])';

function keepTabInside(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== 'Tab') {
    return;
  }
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(FOCUSABLE));
  const first = items[0];
  const last = items.at(-1);
  const leaving = event.shiftKey ? document.activeElement === first : document.activeElement === last;
  if (leaving) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

type PopoverProps = {
  readonly id: string;
  readonly label: string;
  readonly className: string;
  readonly floating: boolean;
  readonly anchorName: string;
  readonly keptInViewport: boolean;
  readonly bind: (element: HTMLElement | null) => void;
  readonly children: ReactNode;
};

function Popover({ id, label, className, floating, anchorName, keptInViewport, bind, children }: PopoverProps): ReactNode {
  const anchoredFallbacks = keptInViewport ? OR_AT_THE_VIEWPORT_FOOT : UNDER_OR_ABOVE;
  const panel = (
    <div
      id={id}
      role="dialog"
      aria-label={label}
      onKeyDown={floating ? keepTabInside : undefined}
      className={`${className} ${POPOVER_FRAME}`}
    >
      {children}
    </div>
  );

  const placed = (
    <div
      ref={bind}
      className={`${floating ? 'absolute' : 'fixed'} z-10 mt-1.5 max-w-[calc(100vw-1rem)]`}
      style={anchoredBelow(anchorName, 'left', floating ? 'flip-inline' : anchoredFallbacks)}
    >
      {panel}
    </div>
  );
  return floating ? createPortal(placed, document.body) : placed;
}

export type PickerPanelProps = {
  readonly surface: PickerSurface;
  readonly label: string;
  readonly popoverLabel?: string;
  readonly closeLabel: string;
  readonly className: string;
  readonly keptInViewport?: boolean | undefined;
  readonly children: (start: string) => ReactNode;
};

export function PickerPanel({
  surface,
  label,
  popoverLabel,
  closeLabel,
  className,
  keptInViewport = false,
  children,
}: PickerPanelProps): ReactNode {
  const { popoverStart, anchorName, bindPopover, sheetStart, sheet, floating, controls, titleId } = surface;
  return (
    <>
      {popoverStart === undefined ? null : (
        <Popover id={controls} label={popoverLabel ?? label} className={className} floating={floating} anchorName={anchorName} keptInViewport={keptInViewport} bind={bindPopover}>
          {children(popoverStart)}
        </Popover>
      )}
      <dialog
        {...sheet.dialogProps}
        id={popoverStart === undefined ? controls : undefined}
        aria-labelledby={titleId}
        data-scroll-lock={floating ? '' : undefined}
        onKeyDown={floating ? keepTabInside : undefined}
        onClick={sheet.closeOnScrim}
        className={`mx-0 mt-auto mb-0 max-h-none w-full max-w-none overflow-hidden rounded-t-panel border-0 bg-ground p-0 text-text backdrop:bg-ground-dark/60 ${floating ? FLOATING_SHEET : ''}`}
      >
        {sheet.open && sheetStart !== undefined ? (
          <>
            <SheetBar titleId={titleId} title={label}>
              <CloseButton label={closeLabel} onClose={sheet.close} />
            </SheetBar>
            <div className={floating ? '' : 'px-4 pt-3 pb-5'}>{children(sheetStart)}</div>
          </>
        ) : null}
      </dialog>
    </>
  );
}

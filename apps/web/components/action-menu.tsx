'use client';

import { CheckIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { anchorNameOf, anchoredBelow, setAnchor, type AnchorEdge } from './anchor';
import { downFrom } from './roving-focus';
import { useDismissOutside, type Containing } from './use-dismiss-outside';

export type ActionMenuItem<Id extends string> = {
  readonly id: Id;
  readonly label: string;
  readonly lang?: string;
  readonly checked?: boolean;
};

export type ActionMenuProps<Id extends string> = {
  readonly items: readonly ActionMenuItem<Id>[];
  readonly start: number;
  readonly onChoose: (id: Id, trigger: HTMLButtonElement | null) => void;
  readonly menuLabel: string;
  readonly triggerLabel?: string;
  readonly triggerClassName: string;
  readonly wrapperClassName: string;
  readonly placement:
    | { readonly className: string }
    | { readonly edge: AnchorEdge; readonly inTopLayer?: boolean };
  readonly disabled?: boolean;
  readonly describedBy?: string;
  readonly children: ReactNode;
};

const PANEL = 'z-10 flex min-w-40 flex-col rounded-control border border-border bg-surface py-1';
const ANCHORED_PANEL = 'fixed mt-1.5 max-w-[calc(100vw-1rem)]';
const TOP_LAYER_PANEL = 'inset-auto mx-0 mb-0 overflow-visible';
const OPENED_BY_SCRIPT_ALONE = 'manual';
const ANCHOR_FALLBACKS = 'flip-block, flip-inline, flip-block flip-inline';
const ITEM = `flex h-control items-center gap-2 px-3 text-left ${typeClasses['body-sm']} text-text hover:bg-surface-hover focus-visible:bg-surface-hover`;

export function ActionMenu<Id extends string>({
  items,
  start,
  onChoose,
  menuLabel,
  triggerLabel,
  triggerClassName,
  wrapperClassName,
  placement,
  disabled = false,
  describedBy,
  children,
}: ActionMenuProps<Id>): ReactNode {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const choices = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();
  const anchorName = anchorNameOf(menuId);
  const anchored = 'edge' in placement;
  const inTopLayer = 'edge' in placement && placement.inTopLayer === true;

  const [together] = useState<{ readonly current: Containing }>(() => ({
    current: {
      contains: (node) => button.current?.contains(node) === true || panel.current?.contains(node) === true,
    },
  }));
  const dismiss = useCallback((): void => {
    setOpen(false);
  }, []);
  useDismissOutside(open, together, dismiss);

  useEffect(() => {
    if (open) {
      choices.current[start]?.focus();
    }
  }, [open, start]);

  const close = (): void => {
    setOpen(false);
    button.current?.focus();
  };

  const choose = (id: Id): void => {
    close();
    onChoose(id, button.current);
  };

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Tab') {
      if (inTopLayer) {
        close();
      } else {
        setOpen(false);
      }
      return;
    }
    const focused = choices.current.findIndex((choice) => choice === document.activeElement);
    const next = downFrom(event.key, focused, start, items.length);
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    choices.current[next]?.focus();
  };

  const panelElement = (
    <div
      ref={(element) => {
        panel.current = element;
        if (inTopLayer) {
          element?.showPopover();
        }
      }}
      popover={inTopLayer ? OPENED_BY_SCRIPT_ALONE : undefined}
      id={menuId}
      role="menu"
      aria-label={menuLabel}
      onKeyDown={moveFocus}
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={(event) => {
        event.stopPropagation();
      }}
      className={[
        PANEL,
        'edge' in placement ? ANCHORED_PANEL : placement.className,
        inTopLayer ? TOP_LAYER_PANEL : '',
      ].join(' ')}
      style={'edge' in placement ? anchoredBelow(anchorName, placement.edge, ANCHOR_FALLBACKS) : undefined}
    >
      {items.map((item, index) => (
        <button
          key={item.id}
          ref={(choice) => {
            choices.current[index] = choice;
          }}
          type="button"
          role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
          aria-checked={item.checked}
          tabIndex={-1}
          lang={item.lang}
          onClick={() => {
            choose(item.id);
          }}
          className={`${ITEM} ${item.checked === true ? 'font-semibold' : ''}`}
        >
          {item.checked === undefined ? null : (
            <span className="inline-flex size-4 text-accent-text">{item.checked ? <CheckIcon /> : null}</span>
          )}
          {item.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className={wrapperClassName}>
      <button
        ref={(element) => {
          button.current = element;
          if (anchored) {
            setAnchor(element, anchorName);
          }
        }}
        type="button"
        aria-label={triggerLabel}
        aria-haspopup
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-describedby={describedBy}
        aria-disabled={disabled || undefined}
        onClick={() => {
          if (!disabled) setOpen((shown) => !shown);
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!disabled) setOpen(true);
          }
        }}
        className={triggerClassName}
      >
        {children}
      </button>
      {open ? (anchored && !inTopLayer ? createPortal(panelElement, document.body) : panelElement) : null}
    </div>
  );
}

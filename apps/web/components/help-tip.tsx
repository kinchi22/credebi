'use client';

import { useTranslations } from 'next-intl';
import { HelpIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BARE_ICON_BUTTON } from './control-classes';
import { isInDialogAbove } from './dialog-above';
import { closestOf, useDismissOutside } from './use-dismiss-outside';
import {
  helpTipAfter,
  helpTipMaxWidth,
  helpTipShift,
  isHelpTipOpen,
  type HelpTipEvent,
  type HelpTipState,
} from './help-tip-state';

const HELP_TIP_ROW = 'relative flex min-w-0 items-center gap-1';

type PanelIconButtonProps = {
  readonly label: string;
  readonly icon: ReactNode;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly fitsContent?: boolean;
  readonly list?: ReactNode;
  readonly children: ReactNode;
};

export function PanelIconButton({ label, icon, disabled = false, className = '', fitsContent = false, list, children }: PanelIconButtonProps): ReactNode {
  const [state, setState] = useState<HelpTipState>('closed');
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const open = isHelpTipOpen(state) && !disabled;

  useLayoutEffect(() => {
    const shown = panel.current;
    const opener = button.current;
    if (!open || shown === null || opener === null) {
      return undefined;
    }
    const keepOnScreen = (): void => {
      const viewportWidth = document.documentElement.clientWidth;
      shown.style.maxWidth = `${String(helpTipMaxWidth(viewportWidth))}px`;
      shown.style.translate = '';
      const { left, width } = shown.getBoundingClientRect();
      const shift = helpTipShift({ left, width }, opener.getBoundingClientRect().right, viewportWidth);
      shown.style.translate = shift === 0 ? '' : `${String(shift)}px`;
    };
    keepOnScreen();
    window.addEventListener('resize', keepOnScreen);
    return () => {
      window.removeEventListener('resize', keepOnScreen);
    };
  }, [open]);

  const apply = (event: HelpTipEvent): void => {
    setState((current) => helpTipAfter(current, event));
  };

  useEffect(() => {
    const row = root.current?.parentElement;
    if (!row) {
      return undefined;
    }
    const leaveRow = (event: PointerEvent): void => {
      if (event.pointerType === 'mouse' && !isInDialogAbove(closestOf(event.relatedTarget), root.current)) {
        setState((current) => helpTipAfter(current, 'leave'));
      }
    };
    row.addEventListener('pointerleave', leaveRow);
    return () => {
      row.removeEventListener('pointerleave', leaveRow);
    };
  }, []);

  const close = useCallback((): void => {
    setState('closed');
  }, []);
  useDismissOutside(open, root, close);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const dismissOnEscape = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || isInDialogAbove(closestOf(event.target), root.current)) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const focused = document.activeElement;
      setState('closed');
      if (focused !== button.current && root.current?.contains(focused) === true) {
        button.current?.focus();
      }
    };
    window.addEventListener('keydown', dismissOnEscape, true);
    return () => {
      window.removeEventListener('keydown', dismissOnEscape, true);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className={`inline-flex shrink-0 ${className}`}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' && !disabled) apply('enter');
      }}
    >
      <button
        ref={button}
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-expanded={open}
        onClick={() => {
          apply('toggle');
        }}
        className={`size-6 ${BARE_ICON_BUTTON}`}
      >
        {icon}
      </button>
      <div ref={panel} className={open ? `absolute top-full left-0 z-10 ${fitsContent ? 'w-max' : 'w-64'} pt-1` : undefined}>
        <div
          className={
            open
              ? `rounded-control border border-border bg-surface px-3 py-2 shadow-lift font-normal text-text ${typeClasses['body-dense']}`
              : undefined
          }
        >
          <div role="status">{open ? children : null}</div>
          {open ? list : null}
        </div>
      </div>
    </div>
  );
}

type HelpTipProps = {
  readonly message: string;
  readonly list?: ReactNode;
  readonly children: ReactNode;
};

export function HelpTip({ message, list, children }: HelpTipProps): ReactNode {
  const t = useTranslations();
  return (
    <PanelIconButton label={t('helpTip.about', { subject: message })} icon={<HelpIcon />} list={list}>
      {children}
    </PanelIconButton>
  );
}

type WarningWithHelpTipProps = {
  readonly message: string;
  readonly list?: ReactNode;
  readonly children: ReactNode;
};

export function WarningWithHelpTip({ message, list, children }: WarningWithHelpTipProps): ReactNode {
  return (
    <div className={`${HELP_TIP_ROW} text-warning ${typeClasses['body-dense']}`}>
      <span>{message}</span>
      <HelpTip message={message} list={list}>
        {children}
      </HelpTip>
    </div>
  );
}

'use client';

import {
  useDraggable,
  useDroppable,
  type Active,
  type Announcements,
} from '@dnd-kit/core';
import { GripIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import { useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { BARE_ICON_BUTTON } from './control-classes';

export const LINE =
  'before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:-translate-y-1/2 before:rounded-control before:bg-accent';

export const LINE_AT_END =
  'after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-control after:bg-accent';

export function DragCopy({ text, children }: { readonly text: string; readonly children: ReactNode }): ReactNode {
  return (
    <div className={`flex items-center gap-2 rounded-control border border-accent bg-surface px-2 py-1.5 ${text}`}>
      <span className={`${BARE_ICON_BUTTON} shrink-0 cursor-grabbing`}>
        <GripIcon />
      </span>
      {children}
    </div>
  );
}

export const BODY_SM = typeClasses['body-sm'];

type Listeners = ReturnType<typeof useDraggable>['listeners'];

export function GripButton({
  label,
  activatorRef,
  listeners,
  ...rest
}: {
  readonly label: string;
  readonly activatorRef: (element: HTMLElement | null) => void;
  readonly listeners: Listeners;
} & ButtonHTMLAttributes<HTMLButtonElement>): ReactNode {
  return (
    <button
      ref={activatorRef}
      type="button"
      aria-label={label}
      className={`${BARE_ICON_BUTTON} shrink-0 cursor-grab touch-none active:cursor-grabbing`}
      {...rest}
      {...listeners}
    >
      <GripIcon />
    </button>
  );
}

type DragRow = {
  readonly rowRef: (element: HTMLElement | null) => void;
  readonly activatorRef: (element: HTMLElement | null) => void;
  readonly listeners: Listeners;
  readonly attributes: ReturnType<typeof useDraggable>['attributes'];
  readonly isDragging: boolean;
};

export function useDragRow({
  id,
  drag,
  drop,
  disabled,
  roleDescription,
}: {
  readonly id: string;
  readonly drag: Record<string, unknown>;
  readonly drop: Record<string, unknown>;
  readonly disabled: boolean;
  readonly roleDescription?: string;
}): DragRow {
  const { setNodeRef, setActivatorNodeRef, listeners, attributes, isDragging } = useDraggable({
    id,
    data: drag,
    disabled,
    ...(roleDescription === undefined ? {} : { attributes: { roleDescription } }),
  });
  const { setNodeRef: setDropRef } = useDroppable({ id, data: drop });
  return {
    rowRef: (element) => {
      setNodeRef(element);
      setDropRef(element);
    },
    activatorRef: setActivatorNodeRef,
    listeners,
    attributes,
    isDragging,
  };
}

export type Announced = {
  readonly key: () => string;
  readonly pickedUp: (active: Active) => string;
  readonly whereNow: (active: Active) => string;
  readonly ended: (active: Active) => string;
  readonly cancelled: (active: Active) => string;
};

export function useDragAnnouncements({ key, pickedUp, whereNow, ended, cancelled }: Announced): {
  readonly announcements: Announcements;
  readonly reset: () => void;
} {
  const announced = useRef<string>(undefined);

  const announceChange = (active: Active): string | undefined => {
    const now = key();
    if (now === announced.current) {
      return undefined;
    }
    announced.current = now;
    return whereNow(active);
  };

  return {
    announcements: {
      onDragStart: ({ active }) => pickedUp(active),
      onDragMove: ({ active }) => announceChange(active),
      onDragOver: ({ active }) => announceChange(active),
      onDragEnd: ({ active }) => ended(active),
      onDragCancel: ({ active }) => cancelled(active),
    },
    reset: () => {
      announced.current = undefined;
    },
  };
}

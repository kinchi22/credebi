'use client';

import { useTranslations } from 'next-intl';
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type Active,
  type Announcements,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import {
  type DomainErrorCode,
  type EntryTemplateId,
  type EntryTemplateOutput,
  type MoveEntryTemplateInput,
} from '@repo/contracts';
import { GripIcon } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';
import {
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { LINE, LINE_AT_END } from './chart-drag';
import { landingOf, stepBetweenRows } from './entry-template-landing';
import { BARE_ICON_BUTTON } from './control-classes';

export type EntryTemplateMove =
  | { readonly outcome: 'saved' }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

export type MoveEntryTemplateAction = (move: unknown) => Promise<EntryTemplateMove>;

type Landing = { readonly before: EntryTemplateId | null };

const Shown = createContext<Landing | undefined>(undefined);

const Held = createContext(false);

const Titles = createContext<ReadonlyMap<string, string>>(new Map());

const Last = createContext<string | undefined>(undefined);

const gripOf = (id: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-template-grip="${CSS.escape(id)}"]`);

function Copy({ title }: { readonly title: string }): ReactNode {
  return (
    <div
      className={`flex items-center gap-2 rounded-control border border-accent bg-surface px-2 py-1.5 ${typeClasses['body-dense']}`}
    >
      <span className={`${BARE_ICON_BUTTON} shrink-0 cursor-grabbing`}>
        <GripIcon />
      </span>
      <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
    </div>
  );
}

export function TemplateDrag({
  templates,
  held,
  onPickUp,
  onMove,
  children,
}: {
  readonly templates: readonly EntryTemplateOutput[];
  readonly held: boolean;
  readonly onPickUp: (picked: boolean) => void;
  readonly onMove: (move: MoveEntryTemplateInput) => void;
  readonly children: ReactNode;
}): ReactNode {
  const t = useTranslations('entryTemplates.drag');
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: stepBetweenRows }),
  );
  const [moving, setMoving] = useState<string>();
  const [shown, setShown] = useState<Landing>();
  const landed = useRef<{ move: MoveEntryTemplateInput | undefined; over: boolean }>({ move: undefined, over: false });
  const announced = useRef<string>(undefined);
  const kept = useRef<string>(undefined);
  const ids = templates.map(({ id }) => id);
  const titles: ReadonlyMap<string, string> = new Map(templates.map(({ id, title }) => [id, title]));
  const titleOf = (active: Active): string => titles.get(String(active.id)) ?? '';

  useLayoutEffect(() => {
    const id = kept.current;
    const grip = id === undefined ? null : gripOf(id);
    if (grip !== null && document.activeElement !== grip) {
      grip.focus();
    }
  });

  const follow = (event: DragMoveEvent | DragOverEvent | DragEndEvent): void => {
    const over = event.over === null ? undefined : String(event.over.id);
    const move = landingOf(ids, String(event.active.id), over);
    landed.current = { move, over: over !== undefined };
    setShown(move === undefined ? undefined : { before: move.before });
  };

  const placeOf = (move: MoveEntryTemplateInput): string =>
    move.before === null ? t('last') : t('before', { sibling: titles.get(move.before) ?? '' });

  const announceChange = (active: Active): string | undefined => {
    const { move, over } = landed.current;
    const key = move === undefined ? String(over) : String(move.before);
    if (key === announced.current) {
      return undefined;
    }
    announced.current = key;
    return move === undefined
      ? t(over ? 'stays' : 'overNothing', { name: titleOf(active) })
      : t('wouldGo', { name: titleOf(active), place: placeOf(move) });
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => t('pickedUp', { name: titleOf(active) }),
    onDragMove: ({ active }) => announceChange(active),
    onDragOver: ({ active }) => announceChange(active),
    onDragEnd: ({ active }) => {
      const { move } = landed.current;
      return move === undefined
        ? t('putBack', { name: titleOf(active) })
        : t('went', { name: titleOf(active), place: placeOf(move) });
    },
    onDragCancel: ({ active }) => t('putBack', { name: titleOf(active) }),
  };

  const stop = (): void => {
    onPickUp(false);
    setMoving(undefined);
    setShown(undefined);
  };

  const copy = moving === undefined ? null : <Copy title={titles.get(moving) ?? ''} />;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements, screenReaderInstructions: { draggable: t('instructions') } }}
      onDragStart={({ active, activatorEvent }) => {
        landed.current = { move: undefined, over: false };
        announced.current = undefined;
        kept.current = activatorEvent instanceof KeyboardEvent ? String(active.id) : undefined;
        onPickUp(true);
        setMoving(String(active.id));
      }}
      onDragMove={follow}
      onDragOver={follow}
      onDragCancel={() => {
        landed.current = { move: undefined, over: false };
        stop();
      }}
      onDragEnd={(event) => {
        follow(event);
        stop();
        const { move } = landed.current;
        if (move !== undefined) {
          onMove(move);
        }
      }}
    >
      <Titles.Provider value={titles}>
        <Shown.Provider value={shown}>
          <Held.Provider value={held}>
            <Last.Provider value={ids.at(-1)}>
              <div
                className="contents"
                onFocusCapture={(event) => {
                  if (kept.current !== undefined && event.target !== gripOf(kept.current)) {
                    kept.current = undefined;
                  }
                }}
              >
                {children}
              </div>
            </Last.Provider>
          </Held.Provider>
        </Shown.Provider>
      </Titles.Provider>
      <DragOverlay dropAnimation={null}>{copy}</DragOverlay>
    </DndContext>
  );
}

export function TemplateRow({
  template,
  className,
  children,
}: {
  readonly template: EntryTemplateOutput;
  readonly className: string;
  readonly children: (grip: ReactNode) => ReactNode;
}): ReactNode {
  const t = useTranslations('entryTemplates');
  const held = useContext(Held);
  const shown = useContext(Shown);
  const last = useContext(Last);
  const { setNodeRef, setActivatorNodeRef, listeners, isDragging } = useDraggable({
    id: template.id,
    disabled: held,
  });
  const { setNodeRef: setDropRef } = useDroppable({ id: template.id });
  const lineBefore = shown !== undefined && shown.before === template.id;
  const lineAfter = shown !== undefined && shown.before === null && last === template.id;

  return (
    <li
      ref={(element) => {
        setNodeRef(element);
        setDropRef(element);
      }}
      className={[
        'relative',
        className,
        isDragging ? 'opacity-50' : '',
        lineBefore ? LINE : '',
        lineAfter ? LINE_AT_END : '',
      ].join(' ')}
    >
      {children(
        <button
          ref={setActivatorNodeRef}
          type="button"
          data-template-grip={template.id}
          aria-disabled={held}
          aria-label={t('move', { name: template.title })}
          className={`${BARE_ICON_BUTTON} shrink-0 cursor-grab touch-none active:cursor-grabbing`}
          {...listeners}
        >
          <GripIcon />
        </button>,
      )}
    </li>
  );
}

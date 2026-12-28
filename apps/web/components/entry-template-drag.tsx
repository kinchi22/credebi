'use client';

import { useTranslations } from 'next-intl';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type Active,
  type DragEndEvent,
  type DragMoveEvent,
  type DragOverEvent,
} from '@dnd-kit/core';
import { type EntryTemplateId, type EntryTemplateOutput, type MoveEntryTemplateInput } from '@repo/contracts';
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { BODY_SM, DragCopy, GripButton, LINE, LINE_AT_END, useDragAnnouncements, useDragRow } from './drag-parts';
import { withinShownList } from './entry-template-collision';
import { landingOf } from './entry-template-landing';
import { RowStepSensor } from './entry-template-sensor';
import { type MoveChange } from './held-move';

export type MoveEntryTemplateAction = (move: unknown) => Promise<MoveChange>;

type Landing = { readonly before: EntryTemplateId | null };

const Shown = createContext<Landing | undefined>(undefined);

const Held = createContext(false);

const Last = createContext<string | undefined>(undefined);

const gripOf = (id: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-template-grip="${CSS.escape(id)}"]`);

type Landed = { readonly move: MoveEntryTemplateInput | undefined; readonly over: boolean };

const UNLANDED: Landed = { move: undefined, over: false };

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
  const [moving, setMoving] = useState<string>();
  const [shown, setShown] = useState<Landing>();
  const landed = useRef<Landed>(UNLANDED);
  const byKeyboard = useRef(false);
  const picked = useRef<string>(undefined);
  const detach = useRef<() => void>(undefined);
  const kept = useRef<string>(undefined);
  const ids = templates.map(({ id }) => id);
  const titles: ReadonlyMap<string, string> = new Map(templates.map(({ id, title }) => [id, title]));
  const titleOf = (active: Active): string => titles.get(String(active.id)) ?? '';

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(RowStepSensor, {
      onStep: (index) => {
        const id = ids[index];
        const move = picked.current === undefined ? undefined : landingOf(ids, picked.current, id);
        land({ move, over: true });
      },
      onAttach: (stop) => {
        detach.current = stop;
      },
    }),
  );

  function land(next: Landed): void {
    landed.current = next;
    setShown(next.move === undefined ? undefined : { before: next.move.before });
  }

  useEffect(
    () => () => {
      detach.current?.();
      onPickUp(false);
    },
    [onPickUp],
  );

  useEffect(() => {
    const letGo = (event: Event): void => {
      const id = kept.current;
      if (id !== undefined && (event.type === 'pointerdown' || event.target !== gripOf(id))) {
        kept.current = undefined;
      }
    };
    const events = ['focusin', 'pointerdown', 'keydown'] as const;
    for (const name of events) {
      document.addEventListener(name, letGo);
    }
    return () => {
      for (const name of events) {
        document.removeEventListener(name, letGo);
      }
    };
  }, []);

  useLayoutEffect(() => {
    const id = kept.current;
    const grip = id === undefined ? null : gripOf(id);
    if (grip !== null && (document.activeElement === null || document.activeElement === document.body)) {
      grip.focus();
    }
  });

  const placeOf = (move: MoveEntryTemplateInput): string =>
    move.before === null ? t('last') : t('before', { sibling: titles.get(move.before) ?? '' });

  const { announcements, reset } = useDragAnnouncements({
    key: () => {
      const { move, over } = landed.current;
      return move === undefined ? String(over) : String(move.before);
    },
    pickedUp: (active) => t('pickedUp', { name: titleOf(active) }),
    whereNow: (active) => {
      const { move, over } = landed.current;
      return move === undefined
        ? t(over ? 'stays' : 'overNothing', { name: titleOf(active) })
        : t('wouldGo', { name: titleOf(active), place: placeOf(move) });
    },
    ended: (active) => {
      const { move } = landed.current;
      return move === undefined
        ? t('putBack', { name: titleOf(active) })
        : t('went', { name: titleOf(active), place: placeOf(move) });
    },
    cancelled: (active) => t('putBack', { name: titleOf(active) }),
  });

  const follow = (event: DragMoveEvent | DragOverEvent | DragEndEvent): void => {
    if (byKeyboard.current) {
      return;
    }
    const over = event.over === null ? undefined : String(event.over.id);
    land({ move: landingOf(ids, String(event.active.id), over), over: over !== undefined });
  };

  const keepFocus = (): void => {
    const focused = document.activeElement;
    const resting = focused === null || focused === document.body || (moving !== undefined && focused === gripOf(moving));
    kept.current = byKeyboard.current && resting ? moving : undefined;
  };

  const stop = (): void => {
    onPickUp(false);
    setMoving(undefined);
    setShown(undefined);
  };

  const dragged = moving === undefined ? undefined : titles.get(moving);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={withinShownList}
      accessibility={{ announcements, restoreFocus: false, screenReaderInstructions: { draggable: t('instructions') } }}
      onDragStart={({ active, activatorEvent }) => {
        landed.current = UNLANDED;
        reset();
        byKeyboard.current = activatorEvent instanceof KeyboardEvent;
        picked.current = String(active.id);
        onPickUp(true);
        setMoving(String(active.id));
      }}
      onDragMove={follow}
      onDragOver={follow}
      onDragCancel={() => {
        landed.current = UNLANDED;
        keepFocus();
        stop();
      }}
      onDragEnd={(event) => {
        follow(event);
        keepFocus();
        stop();
        const { move } = landed.current;
        if (move !== undefined) {
          onMove(move);
        }
      }}
    >
      <Shown.Provider value={shown}>
        <Held.Provider value={held}>
          <Last.Provider value={ids.at(-1)}>{children}</Last.Provider>
        </Held.Provider>
      </Shown.Provider>
      <DragOverlay dropAnimation={null}>
        {dragged === undefined ? null : (
          <DragCopy text={BODY_SM}>
            <span className="min-w-0 flex-1 wrap-anywhere">{dragged}</span>
          </DragCopy>
        )}
      </DragOverlay>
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
  const { rowRef, activatorRef, listeners, attributes, isDragging } = useDragRow({
    id: template.id,
    drag: {},
    drop: {},
    disabled: held,
    roleDescription: t('drag.grip'),
  });
  const lineBefore = shown !== undefined && shown.before === template.id;
  const lineAfter = shown !== undefined && shown.before === null && last === template.id;

  return (
    <li
      ref={rowRef}
      className={[
        'relative',
        className,
        isDragging ? 'opacity-50' : '',
        lineBefore ? LINE : '',
        lineAfter ? LINE_AT_END : '',
      ].join(' ')}
    >
      {children(
        <GripButton
          label={t('move', { name: template.title })}
          activatorRef={activatorRef}
          listeners={listeners}
          data-template-grip={template.id}
          data-own-drag
          {...attributes}
        />,
      )}
    </li>
  );
}

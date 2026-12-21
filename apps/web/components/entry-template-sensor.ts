import { type Activators, type DraggableNode, type SensorInstance, type SensorProps } from '@dnd-kit/core';
import { rowKeyOf, steppedRow } from './entry-template-landing';

export type RowStepOptions = {
  readonly onStep: (index: number) => void;
  readonly onAttach: (detach: () => void) => void;
};

const READY_TRIES = 120;

const centreOf = (element: Element): number => {
  const { top, height } = element.getBoundingClientRect();
  return top + height / 2;
};

export class RowStepSensor implements SensorInstance {
  autoScrollEnabled = false;
  private readonly rows: readonly Element[];
  private readonly origin: number;
  private readonly activator: Element | null;
  private index: number;
  private abandoned = false;

  constructor(private readonly props: SensorProps<RowStepOptions>) {
    const node = props.activeNode.node.current;
    this.rows = [...(node?.parentElement?.children ?? [])];
    this.index = node === null ? 0 : this.rows.indexOf(node);
    this.origin = node === null ? 0 : centreOf(node);
    this.activator = props.activeNode.activatorNode.current;
    for (const [name, listener] of this.listeners) {
      document.addEventListener(name, listener);
    }
    props.options.onAttach(() => {
      this.abandoned = true;
      this.detach();
    });
    props.onStart({ x: 0, y: 0 });
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const key = rowKeyOf(event.code);
    if (event === this.props.event || key === undefined) {
      return;
    }
    if (key.kind === 'step') {
      event.preventDefault();
      this.step(key.by);
      return;
    }
    event.preventDefault();
    if (event.repeat) {
      return;
    }
    this.finish(key.kind === 'cancel');
  };

  private readonly handleFocusIn = (event: FocusEvent): void => {
    if (event.target !== this.activator) {
      this.finish(true);
    }
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (this.activator?.contains(event.target as Node | null) !== true) {
      this.finish(true);
    }
  };

  private readonly handleVisibilityChange = (): void => {
    this.finish(true);
  };

  private readonly listeners: readonly (readonly [string, EventListener])[] = [
    ['keydown', this.handleKeyDown as EventListener],
    ['focusin', this.handleFocusIn as EventListener],
    ['pointerdown', this.handlePointerDown as EventListener],
    ['visibilitychange', this.handleVisibilityChange],
  ];

  private finish(cancel: boolean): void {
    this.detach();
    this.whenReady(() => {
      if (cancel) {
        this.props.onCancel();
      } else {
        this.props.onEnd();
      }
    });
  }

  private step(by: 1 | -1): void {
    const next = steppedRow(this.index, by, this.rows.length);
    const target = this.rows[next];
    if (next === this.index || target === undefined) {
      return;
    }
    this.index = next;
    target.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    this.props.options.onStep(next);
    this.props.onMove({ x: 0, y: centreOf(target) - this.origin });
  }

  private whenReady(finish: () => void, tries = 0): void {
    if (this.abandoned) {
      return;
    }
    const { active, scrollAdjustedTranslate } = this.props.context.current;
    if ((active !== null && scrollAdjustedTranslate !== null) || tries >= READY_TRIES) {
      finish();
      return;
    }
    requestAnimationFrame(() => {
      this.whenReady(finish, tries + 1);
    });
  }

  private detach(): void {
    for (const [name, listener] of this.listeners) {
      document.removeEventListener(name, listener);
    }
  }

  static activators: Activators<RowStepOptions> = [
    {
      eventName: 'onKeyDown',
      handler: (
        event: { readonly nativeEvent: KeyboardEvent; readonly target: EventTarget; readonly preventDefault: () => void },
        _options: RowStepOptions,
        { active }: { readonly active: DraggableNode },
      ): boolean => {
        const { code, repeat } = event.nativeEvent;
        if (repeat || (code !== 'Space' && code !== 'Enter')) {
          return false;
        }
        const activator = active.activatorNode.current;
        if (activator !== null && event.target !== activator) {
          return false;
        }
        event.preventDefault();
        return true;
      },
    },
  ];
}

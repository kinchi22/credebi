'use client';

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { anchoredAbove, roomBesideAnchor } from './anchor';
import { duringComposition } from './composition';
import { CONTROL } from './control-classes';
import { useFormLocked } from './use-form-lock';

export type ComboboxProps<Option> = {
  readonly id: string;
  readonly labelId: string;
  readonly name?: string;
  readonly value: string;
  readonly offered: readonly Option[];
  readonly keyOf: (option: Option) => string;
  readonly renderOption: (option: Option) => ReactNode;
  readonly optionLabel?: (option: Option) => string;
  readonly onType: (text: string) => void;
  readonly onChoose: (option: Option) => void;
  readonly placeholder?: string;
  readonly className?: string;
  readonly emptyMessage?: ReactNode;
  readonly inputRef?: Ref<HTMLInputElement>;
  readonly onOpen?: (input: HTMLInputElement) => void;
  readonly onEscapeClosed?: () => void;
  readonly onLeave?: () => void;
  readonly listAbove?: string;
};

const LIST = 'z-10 max-h-60 overflow-y-auto rounded-control border border-border bg-surface py-1';
const TALLEST_LIST = '15rem';
const LIST_BELOW = `absolute inset-x-0 top-full mt-1 ${LIST}`;
const LIST_ABOVE = `fixed my-1 ${LIST}`;
const EMPTY = 'px-2 py-1.5 text-text-muted';
const OPTION =
  'px-2 py-1.5 wrap-anywhere text-text hover:bg-surface-hover aria-selected:bg-surface-hover';

const step = (count: number, at: number, by: 1 | -1): number => {
  if (count === 0) {
    return -1;
  }
  const next = at === -1 ? (by === 1 ? 0 : count - 1) : at + by;
  return (next + count) % count;
};

export function Combobox<Option>({
  id,
  labelId,
  name,
  value,
  offered,
  keyOf,
  renderOption,
  optionLabel,
  onType,
  onChoose,
  placeholder,
  className = '',
  emptyMessage,
  inputRef,
  onOpen,
  onEscapeClosed,
  onLeave,
  listAbove,
}: ComboboxProps<Option>): ReactNode {
  const locked = useFormLocked();
  const [open, setOpen] = useState(false);
  if (locked && open) {
    setOpen(false);
  }
  const [active, setActive] = useState<string>();
  const composing = useRef(false);
  const list = useRef<HTMLUListElement>(null);

  const listId = `${id}-options`;
  const shown = !locked && open && (offered.length > 0 || emptyMessage !== undefined);
  const activeAt = shown && active !== undefined ? offered.findIndex((option) => keyOf(option) === active) : -1;
  const activeOption = activeAt === -1 ? undefined : offered[activeAt];
  const optionId = (index: number): string => `${listId}-${String(index)}`;

  useLayoutEffect(() => {
    const element = list.current;
    const field = element?.previousElementSibling;
    if (listAbove === undefined || !shown || !element || !field) return undefined;
    const fit = (): void => {
      const room = roomBesideAnchor(field.getBoundingClientRect(), window.innerHeight);
      element.style.maxHeight = `min(${TALLEST_LIST}, ${String(room)}px)`;
    };
    fit();
    window.addEventListener('resize', fit);
    document.addEventListener('scroll', fit, true);
    return () => {
      window.removeEventListener('resize', fit);
      document.removeEventListener('scroll', fit, true);
    };
  }, [listAbove, shown]);

  const close = (): void => {
    setOpen(false);
    setActive(undefined);
  };

  const choose = (option: Option): void => {
    close();
    onChoose(option);
  };

  const openFrom = (input: HTMLInputElement): void => {
    if (!open) {
      onOpen?.(input);
    }
    setOpen(true);
  };

  const moveTo = (input: HTMLInputElement, index: number): void => {
    openFrom(input);
    const option = offered[index];
    setActive(option === undefined ? undefined : keyOf(option));
    if (option !== undefined) {
      list.current
        ?.querySelector(`#${CSS.escape(optionId(index))}`)
        ?.scrollIntoView({ block: 'nearest' });
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    const composition = duringComposition(event.nativeEvent, composing.current);
    if (composition === 'hold') {
      event.preventDefault();
      event.stopPropagation();
    }
    if (composition !== 'none') {
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        moveTo(event.currentTarget, shown ? step(offered.length, activeAt, 1) : 0);
        return;
      case 'ArrowUp':
        event.preventDefault();
        moveTo(event.currentTarget, shown ? step(offered.length, activeAt, -1) : offered.length - 1);
        return;
      case 'Enter':
        if (activeOption !== undefined) {
          event.preventDefault();
          choose(activeOption);
        }
        return;
      case 'Escape':
        if (shown) {
          event.preventDefault();
          event.stopPropagation();
          close();
        } else if (onEscapeClosed !== undefined) {
          event.preventDefault();
          event.stopPropagation();
          onEscapeClosed();
        }
        return;
      default:
        return;
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        id={id}
        name={name}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={activeAt === -1 ? undefined : optionId(activeAt)}
        value={value}
        disabled={locked}
        placeholder={placeholder}
        onChange={(event) => {
          onType(event.target.value);
          setOpen(true);
          if (!composing.current) {
            setActive(undefined);
          }
        }}
        onClick={(event) => {
          openFrom(event.currentTarget);
        }}
        onBlur={() => {
          close();
          onLeave?.();
        }}
        onKeyDown={onKeyDown}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
        className={`${CONTROL} ${className}`}
      />
      <ul
        ref={list}
        id={listId}
        role="listbox"
        aria-labelledby={labelId}
        hidden={!shown}
        onMouseDown={(event) => {
          event.preventDefault();
        }}
        className={listAbove === undefined ? LIST_BELOW : LIST_ABOVE}
        style={listAbove === undefined ? undefined : anchoredAbove(listAbove)}
      >
        {offered.map((option, index) => (
          <li
            key={keyOf(option)}
            id={optionId(index)}
            role="option"
            aria-selected={index === activeAt}
            aria-label={optionLabel?.(option)}
            onClick={() => {
              choose(option);
            }}
            className={OPTION}
          >
            {renderOption(option)}
          </li>
        ))}
        {offered.length === 0 && emptyMessage !== undefined ? (
          <li role="presentation" className={EMPTY}>
            {emptyMessage}
          </li>
        ) : null}
      </ul>
    </>
  );
}

'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useTranslations } from 'next-intl';
import { DiscardChanges } from './discard-changes';
import { useModalDialog } from './use-modal-dialog';

export type UnsavedInput = {
  readonly kind: 'editedEntry' | 'newEntry';
  readonly dirty: () => boolean;
};

type LeaveGuard = {
  readonly register: (source: UnsavedInput) => () => void;
  readonly hold: (opener: () => HTMLElement | null, proceed: () => void) => boolean;
};

const NO_GUARD: LeaveGuard = {
  register: () => () => undefined,
  hold: () => false,
};

const LeaveGuardContext = createContext<LeaveGuard>(NO_GUARD);

export const useLeaveGuard = (): LeaveGuard => useContext(LeaveGuardContext);

export function useUnsavedInput(source: UnsavedInput | undefined): void {
  const { register } = useLeaveGuard();
  useEffect(() => {
    if (source === undefined) {
      return undefined;
    }
    return register(source);
  }, [register, source]);
}

const fieldsOnPage = (): string =>
  JSON.stringify(
    [...document.querySelectorAll<HTMLInputElement>('input, select, textarea')].map((field) => [
      field.name,
      field.value,
      field.checked,
    ]),
  );

export function LeaveGuardProvider({ children }: { readonly children: ReactNode }): ReactNode {
  const sources = useRef(new Set<UnsavedInput>());
  const proceeding = useRef<(() => void) | undefined>(undefined);
  const discard = useModalDialog({ closesWhenWide: false });
  const [body, setBody] = useState('');
  const t = useTranslations();
  const { show } = discard;

  const inputWhenDiscarded = useRef<string | undefined>(undefined);

  const holdsUnsavedInput = useCallback((): boolean => {
    if (inputWhenDiscarded.current !== undefined) {
      if (inputWhenDiscarded.current === fieldsOnPage()) {
        return false;
      }
      inputWhenDiscarded.current = undefined;
    }
    return [...sources.current].some((source) => source.dirty());
  }, []);

  const warn = useCallback(
    (event: BeforeUnloadEvent): void => {
      if (holdsUnsavedInput()) {
        event.preventDefault();
      }
    },
    [holdsUnsavedInput],
  );

  const syncWarning = useCallback((): void => {
    if (holdsUnsavedInput()) {
      window.addEventListener('beforeunload', warn);
    } else {
      window.removeEventListener('beforeunload', warn);
    }
  }, [holdsUnsavedInput, warn]);

  useEffect(() => {
    const events = ['input', 'change', 'click', 'keyup'] as const;
    for (const name of events) {
      document.addEventListener(name, syncWarning);
    }
    return () => {
      for (const name of events) {
        document.removeEventListener(name, syncWarning);
      }
      window.removeEventListener('beforeunload', warn);
    };
  }, [syncWarning, warn]);

  const register = useCallback(
    (source: UnsavedInput): (() => void) => {
      sources.current.add(source);
      inputWhenDiscarded.current = undefined;
      syncWarning();
      return () => {
        sources.current.delete(source);
        syncWarning();
      };
    },
    [syncWarning],
  );

  const guard = useMemo<LeaveGuard>(
    () => ({
      register,
      hold: (opener, proceed) => {
        const kinds = new Set([...sources.current].filter((source) => source.dirty()).map((source) => source.kind));
        if (kinds.size === 0) {
          return false;
        }
        proceeding.current = proceed;
        const entry = t('discardChanges.entry');
        const newEntry = t('discardChanges.newEntry');
        setBody(
          kinds.size === 2
            ? t('discardChanges.both', { entry, newEntry })
            : kinds.has('editedEntry')
              ? entry
              : newEntry,
        );
        show(opener());
        return true;
      },
    }),
    [register, show, t],
  );

  return (
    <LeaveGuardContext value={guard}>
      {children}
      <DiscardChanges
        dialog={discard}
        body={body}
        onDiscard={() => {
          const proceed = proceeding.current;
          proceeding.current = undefined;
          inputWhenDiscarded.current = fieldsOnPage();
          syncWarning();
          discard.close();
          proceed?.();
        }}
      />
    </LeaveGuardContext>
  );
}

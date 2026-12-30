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
import { focusLost } from './focus-after-lock';
import { useHeldTraversals } from './use-held-traversals';
import { useModalDialog } from './use-modal-dialog';

export type UnsavedInput = {
  readonly kind: 'editedEntry' | 'newEntry' | 'template' | 'editedTemplate' | 'budgetPlan' | 'proposal';
  readonly dirty: () => boolean;
  readonly holdsTraversals?: boolean;
  readonly restoreFocus?: () => void;
};

type LeaveGuard = {
  readonly register: (source: UnsavedInput) => () => void;
  readonly hold: (opener: () => HTMLElement | null, proceed: () => void) => boolean;
  readonly ask: (opener: () => HTMLElement | null, body: string, proceed: () => void) => void;
  readonly settle: () => void;
  readonly watchLeaving: () => () => boolean;
};

const NO_GUARD: LeaveGuard = {
  register: () => () => undefined,
  hold: () => false,
  ask: (_opener, _body, proceed) => {
    proceed();
  },
  settle: () => undefined,
  watchLeaving: () => () => false,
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
  const [finishedSaves, setFinishedSaves] = useState(0);
  const t = useTranslations();
  const { show, open, close } = discard;
  const dialog = discard.dialogProps.ref;

  const inputWhenDiscarded = useRef<string | undefined>(undefined);
  const leavings = useRef(0);

  const holdsUnsavedInput = useCallback((): boolean => {
    if (inputWhenDiscarded.current !== undefined) {
      if (inputWhenDiscarded.current === fieldsOnPage()) {
        return false;
      }
      inputWhenDiscarded.current = undefined;
    }
    return [...sources.current].some((source) => source.dirty());
  }, []);

  const settle = useCallback((): void => {
    setFinishedSaves((count) => count + 1);
  }, []);

  const unsavedKinds = useCallback(
    (): ReadonlySet<UnsavedInput['kind']> =>
      new Set([...sources.current].filter((source) => source.dirty()).map((source) => source.kind)),
    [],
  );

  const bodyFor = useCallback(
    (kinds: ReadonlySet<UnsavedInput['kind']>): string => {
      if (kinds.has('proposal')) {
        return t(kinds.size > 1 ? 'discardChanges.several' : 'discardChanges.proposal');
      }
      if (kinds.has('budgetPlan')) {
        return t('discardChanges.budgetPlan');
      }
      if (kinds.has('template') || kinds.has('editedTemplate')) {
        if (kinds.size > 1) {
          return t('discardChanges.several');
        }
        return t(kinds.has('template') ? 'discardChanges.newTemplate' : 'discardChanges.template');
      }
      return kinds.size === 2
        ? t('discardChanges.both')
        : kinds.has('editedEntry')
          ? t('discardChanges.entry')
          : t('discardChanges.newEntry');
    },
    [t],
  );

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

  const asked = useRef<(proceed: () => void) => void>(() => undefined);
  const markHeld = useHeldTraversals(
    useCallback(
      () =>
        holdsUnsavedInput() &&
        [...sources.current].some((source) => source.holdsTraversals === true && source.dirty()),
      [holdsUnsavedInput],
    ),
    useCallback((proceed: () => void): void => {
      asked.current(proceed);
    }, []),
  );

  const register = useCallback(
    (source: UnsavedInput): (() => void) => {
      sources.current.add(source);
      inputWhenDiscarded.current = undefined;
      if (source.holdsTraversals === true) {
        markHeld();
      }
      syncWarning();
      return () => {
        sources.current.delete(source);
        syncWarning();
      };
    },
    [syncWarning, markHeld],
  );

  const guard = useMemo<LeaveGuard>(
    () => ({
      register,
      hold: (opener, proceed) => {
        leavings.current += 1;
        const kinds = unsavedKinds();
        if (kinds.size === 0) {
          return false;
        }
        proceeding.current = proceed;
        setBody(bodyFor(kinds));
        show(opener());
        return true;
      },
      ask: (opener, askedBody, proceed) => {
        proceeding.current = proceed;
        setBody(askedBody);
        show(opener());
      },
      settle,
      watchLeaving: () => {
        const before = leavings.current;
        return () => leavings.current !== before;
      },
    }),
    [register, show, settle, unsavedKinds, bodyFor],
  );

  useEffect(() => {
    asked.current = (proceed) => {
      const focused = document.activeElement;
      if (!guard.hold(() => (focused instanceof HTMLElement ? focused : null), proceed)) {
        proceed();
      }
    };
  }, [guard]);

  useEffect(() => {
    if (!open) {
      proceeding.current = undefined;
      if (focusLost<Node>(document.activeElement, document.body, dialog.current)) {
        for (const source of sources.current) {
          source.restoreFocus?.();
        }
      }
    }
  }, [open, dialog]);

  useEffect(() => {
    const proceed = proceeding.current;
    if (finishedSaves === 0 || proceed === undefined) {
      return;
    }
    const kinds = unsavedKinds();
    if (kinds.size === 0) {
      proceeding.current = undefined;
      close();
      proceed();
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the open question is re-worded only after every form has re-rendered, which only an effect observes
    setBody(bodyFor(kinds));
  }, [finishedSaves, unsavedKinds, bodyFor, close]);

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

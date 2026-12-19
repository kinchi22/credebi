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
import { useLocale } from 'next-intl';
import { DiscardChanges } from './discard-changes';
import { joinSentences } from './unsaved-input';
import { useModalDialog } from './use-modal-dialog';

export type UnsavedInput = {
  readonly sentence: string;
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

export function LeaveGuardProvider({ children }: { readonly children: ReactNode }): ReactNode {
  const sources = useRef(new Set<UnsavedInput>());
  const proceeding = useRef<(() => void) | undefined>(undefined);
  const discard = useModalDialog({ closesWhenWide: false });
  const [body, setBody] = useState('');
  const locale = useLocale();
  const { show } = discard;

  const register = useCallback((source: UnsavedInput): (() => void) => {
    sources.current.add(source);
    return () => {
      sources.current.delete(source);
    };
  }, []);

  const guard = useMemo<LeaveGuard>(
    () => ({
      register,
      hold: (opener, proceed) => {
        const sentences = [...sources.current].filter((source) => source.dirty()).map((source) => source.sentence);
        if (sentences.length === 0) {
          return false;
        }
        proceeding.current = proceed;
        setBody(joinSentences(sentences, locale));
        show(opener());
        return true;
      },
    }),
    [register, show, locale],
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
          discard.close();
          proceed?.();
        }}
      />
    </LeaveGuardContext>
  );
}

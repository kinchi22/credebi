import { type EntryId, type PostedEntry } from '@repo/contracts';
import { useLayoutEffect, useRef } from 'react';
import { type EntryControls } from './entry-list';
import { focusAfterResult, type EntryResult } from './entry-result-focus';
import { focusLost } from './focus-after-lock';

const actionsOf = (id: EntryId): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-entry="${CSS.escape(id)}"] button[aria-haspopup]`);

export function useFocusAfterEntryResult(
  entries: readonly PostedEntry[],
  controls: EntryControls,
  focusHeading: () => void,
): EntryControls {
  const shown = useRef(entries.map((entry) => entry.id));
  const result = useRef<EntryResult<EntryId>>(undefined);

  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = entries.map((entry) => entry.id);
    if (result.current === undefined) return;
    const focus = focusAfterResult(before, shown.current, result.current);
    if (focus === undefined) return;
    result.current = undefined;
    if (!focusLost<Node>(document.activeElement, document.body, null)) return;
    if (focus.to === 'heading') {
      focusHeading();
      return;
    }
    const button = actionsOf(focus.id);
    button?.focus();
    button?.scrollIntoView({ block: 'nearest' });
  }, [entries, focusHeading]);

  return {
    ...controls,
    editEntry: async (id, previous, form) => {
      const answer = await controls.editEntry(id, previous, form);
      if (answer.outcome === 'saved' && answer.entryId !== undefined) {
        result.current = { id: id as EntryId, replacement: answer.entryId };
      }
      return answer;
    },
    deleteEntry: async (id) => {
      const answer = await controls.deleteEntry(id);
      if (answer.outcome === 'deleted') {
        result.current = { id: id as EntryId };
      }
      return answer;
    },
  };
}

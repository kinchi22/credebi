import { type EntryId, type PostedEntry } from '@repo/contracts';
import { useLayoutEffect, useRef } from 'react';
import { type EntryControls } from './entry-list';
import { deletedResult, editedResult, focusAfterResult, type EntryResult } from './entry-result-focus';
import { focusLost } from './focus-after-lock';
import { scrollClearOfTopBar } from './scroll-clear-of-top-bar';

const rowOf = (id: EntryId): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-entry="${CSS.escape(id)}"]`);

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
    const row = rowOf(focus.id);
    scrollClearOfTopBar(row);
    row?.querySelector<HTMLElement>('button[aria-haspopup]')?.focus();
  }, [entries, focusHeading]);

  return {
    ...controls,
    editEntry: async (id, previous, form) => {
      const answer = await controls.editEntry(id, previous, form);
      result.current = editedResult(id as EntryId, answer) ?? result.current;
      return answer;
    },
    deleteEntry: async (id) => {
      const answer = await controls.deleteEntry(id);
      result.current = deletedResult(id as EntryId, answer) ?? result.current;
      return answer;
    },
  };
}

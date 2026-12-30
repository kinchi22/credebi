'use client';

import { type ChartOutput, type EntryFormMode, type OfferedTitle, type ProposedEntry } from '@repo/contracts';
import { type ReactNode, type Ref } from 'react';
import { cardEditOf, editableCard } from './card-edit';
import { EditEntry } from './edit-entry';
import { type OpenableDialog } from './use-modal-dialog';

export type CardBooks = {
  readonly chart: ChartOutput;
  readonly titles: readonly OfferedTitle[];
  readonly entryFormMode: EntryFormMode;
};

export type LoadCardBooksAction = () => Promise<
  { readonly outcome: 'read'; readonly books: CardBooks } | { readonly outcome: 'failed' | 'signed_out' }
>;

export type CardEditDialogProps = CardBooks & {
  readonly card: ProposedEntry;
  readonly onSave: (edited: ProposedEntry) => void;
  readonly ref: Ref<OpenableDialog>;
};

export function CardEditDialog({ card, onSave, ref, ...books }: CardEditDialogProps): ReactNode {
  return (
    <EditEntry
      ref={ref}
      entry={editableCard(card)}
      {...books}
      action={(_previous, fields) => {
        const { answer, edited } = cardEditOf(card, fields, books.chart);
        if (edited !== undefined) onSave(edited);
        return Promise.resolve(answer);
      }}
    />
  );
}

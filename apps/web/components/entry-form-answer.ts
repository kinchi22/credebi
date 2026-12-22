import { type DomainErrorCode, type PostedEntry } from '@repo/contracts';
import { unstable_rethrow } from 'next/navigation';

export type EntryFormState =
  | { readonly outcome: 'idle' }
  | { readonly outcome: 'saved' }
  | { readonly outcome: 'repeated'; readonly saved: PostedEntry }
  | { readonly outcome: 'rejected'; readonly code: DomainErrorCode };

export type EntryFormAction = (previous: EntryFormState, form: FormData) => Promise<EntryFormState>;

export const saveFailed = (): EntryFormState => ({ outcome: 'rejected', code: 'DEPENDENCY_UNAVAILABLE' });

export async function answerOf(
  action: EntryFormAction,
  previous: EntryFormState,
  form: FormData,
): Promise<EntryFormState> {
  try {
    return await action(previous, form);
  } catch (thrown) {
    unstable_rethrow(thrown);
    return saveFailed();
  }
}

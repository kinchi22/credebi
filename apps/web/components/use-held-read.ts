import { useState } from 'react';
import { type SectionRead } from '../server/section-read';
import { heldAfter, type HeldRead } from './held-read';

export function useHeldRead<Data>(read: SectionRead<Data>): HeldRead<Data> {
  const [held, setHeld] = useState(() => heldAfter(undefined, read));
  const next = heldAfter(held, read);
  if (next !== held) {
    setHeld(next);
  }
  return next;
}

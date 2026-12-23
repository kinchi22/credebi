import { useState } from 'react';
import { heldAfter, type HeldRead, type SectionRead } from './held-read';

export function useHeldRead<Data>(read: SectionRead<Data>): HeldRead<Data> {
  const [held, setHeld] = useState(() => heldAfter(undefined, read));
  const next = heldAfter(held, read);
  if (next !== held) {
    setHeld(next);
  }
  return next;
}

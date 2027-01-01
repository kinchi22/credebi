import { createContext, useContext } from 'react';

export type AwaitListReadAgain = () => Promise<void>;

export const ListReadAgainContext = createContext<AwaitListReadAgain>(() => Promise.resolve());

export function useListReadAgain(): AwaitListReadAgain {
  return useContext(ListReadAgainContext);
}

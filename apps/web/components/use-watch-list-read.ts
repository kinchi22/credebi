import { createContext, useContext } from 'react';

export type WatchListRead = () => Promise<void>;

export const WatchListReadContext = createContext<WatchListRead>(() => Promise.resolve());

export function useWatchListRead(): WatchListRead {
  return useContext(WatchListReadContext);
}

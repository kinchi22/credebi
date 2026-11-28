import 'server-only';
import { cache } from 'react';
import { readOfRequest } from './signed-in-read-request';

export const settingsOfRequest = cache((returnPath: string) =>
  readOfRequest(returnPath, (caller) => caller.settings.read()),
);

export const chartOfRequest = cache((returnPath: string) =>
  readOfRequest(returnPath, (caller) => caller.accounts.chart()),
);

export const titlesOfRequest = cache((returnPath: string) =>
  readOfRequest(returnPath, (caller) => caller.entries.titles()),
);

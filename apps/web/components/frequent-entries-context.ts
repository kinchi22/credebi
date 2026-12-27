import { type EntryTemplateOutput } from '@repo/contracts';
import { createContext } from 'react';
import { type PickerSurface } from './picker-surface';

export type FrequentEntriesControl = {
  readonly surface: PickerSurface;
  readonly dueCount: number;
  readonly onOpen: () => void;
};

export const FrequentEntriesContext = createContext<FrequentEntriesControl | undefined>(undefined);

export type TemplateFiller = (template: EntryTemplateOutput, day?: string) => void;

export type RegisterTemplateFiller = (filler: TemplateFiller) => () => void;

export const TemplateFillerContext = createContext<RegisterTemplateFiller | undefined>(undefined);

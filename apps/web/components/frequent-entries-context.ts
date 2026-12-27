import { type EntryTemplateOutput } from '@repo/contracts';
import { createContext } from 'react';
import { type PickerSurface } from './picker-surface';

export const FrequentEntriesContext = createContext<PickerSurface | undefined>(undefined);

export type TemplateFiller = (template: EntryTemplateOutput, day?: string) => void;

export type RegisterTemplateFiller = (filler: TemplateFiller) => () => void;

export const TemplateFillerContext = createContext<RegisterTemplateFiller | undefined>(undefined);

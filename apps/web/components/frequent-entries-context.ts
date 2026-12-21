import { createContext } from 'react';
import { type PickerSurface } from './picker-surface';

export const FrequentEntriesContext = createContext<PickerSurface | undefined>(undefined);

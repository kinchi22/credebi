import { type EntryFormMode } from '@repo/contracts';
import { type ReactNode } from 'react';
import { type EntryFormProps } from './entry-form';
import { MultiLineEntryForm } from './multi-line-entry-form';
import { TwoLineEntryForm } from './two-line-entry-form';

export const FORM_BY_MODE: Readonly<Record<EntryFormMode, (props: EntryFormProps) => ReactNode>> = {
  'two-line': TwoLineEntryForm,
  'multi-line': MultiLineEntryForm,
};

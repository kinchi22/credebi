import { type Language } from '@repo/contracts';
import { english } from './vocabulary-en';
import { japanese } from './vocabulary-ja';
import { korean } from './vocabulary-ko';
import { type Vocabulary } from './vocabulary-types';

export const VOCABULARY: Readonly<Record<Language, Vocabulary>> = {
  en: english,
  ko: korean,
  ja: japanese,
};

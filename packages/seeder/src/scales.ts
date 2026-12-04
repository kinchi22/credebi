import { type Language } from '@repo/contracts';

export const SCALES: Readonly<Record<Language, { readonly factor: number; readonly step: number }>> = {
  en: { factor: 1, step: 1 },
  ko: { factor: 1300, step: 100 },
  ja: { factor: 150, step: 10 },
};

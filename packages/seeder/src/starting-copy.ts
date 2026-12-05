import { type Language } from '@repo/contracts';
import { en } from '../../../apps/web/messages/en';
import { ja } from '../../../apps/web/messages/ja';
import { ko } from '../../../apps/web/messages/ko';

const STARTING_CHART_COPY = {
  en: en.startingChart,
  ko: ko.startingChart,
  ja: ja.startingChart,
} as const;

export const startingChartCopy = (language: Language): (typeof STARTING_CHART_COPY)[Language] =>
  STARTING_CHART_COPY[language];

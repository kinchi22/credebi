import { PANEL } from '@repo/ui';
import { typeClasses } from '@repo/ui/type-classes';

export const MUTED_TEXT = `${typeClasses['body-sm']} text-text-muted`;
export const DANGER_TEXT = `${typeClasses['body-sm']} text-danger`;
export const FORM_REFUSAL = `min-w-0 flex-1 text-danger ${typeClasses['body-dense']}`;
export const LINK = 'text-accent-text underline hover:text-accent-text-hover';
export const ACCOUNT_LINK = 'text-inherit no-underline cursor-pointer';
export const PAGE_HEADING = `${typeClasses.h1} mb-1 wide:mb-2`;
export const TREND_PANEL = `${PANEL} min-w-0`;
export const TREND_CHART_FRAME = 'h-80 min-w-0 wide:h-96';

export const ACCOUNT_TREND_CHART_FRAME = 'h-50 min-w-0 wide:h-60';

export const RESULTS_FRAME = 'flex flex-col gap-2';

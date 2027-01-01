export type HelpTipState = 'closed' | 'hovered' | 'pinned';

export type HelpTipEvent = 'enter' | 'leave' | 'toggle' | 'dismiss';

export function helpTipAfter(state: HelpTipState, event: HelpTipEvent): HelpTipState {
  switch (event) {
    case 'enter':
      return state === 'closed' ? 'hovered' : state;
    case 'leave':
      return state === 'hovered' ? 'closed' : state;
    case 'toggle':
      return state === 'pinned' ? 'closed' : 'pinned';
    case 'dismiss':
      return 'closed';
  }
}

export const isHelpTipOpen = (state: HelpTipState): boolean => state !== 'closed';

const HELP_TIP_GUTTER = 24;

export type PanelPlace = {
  readonly left: number;
  readonly width: number;
};

export function helpTipShift({ left, width }: PanelPlace, buttonRight: number, viewportWidth: number): number {
  const toButtonEnd = Math.max(0, buttonRight - (left + width));
  const alignedLeft = left + toButtonEnd;
  const overflow = alignedLeft + width - (viewportWidth - HELP_TIP_GUTTER);
  const back = Math.min(overflow, Math.max(0, alignedLeft - HELP_TIP_GUTTER));
  return toButtonEnd - Math.max(0, back);
}

export const helpTipMaxWidth = (viewportWidth: number): number =>
  viewportWidth - 2 * HELP_TIP_GUTTER;

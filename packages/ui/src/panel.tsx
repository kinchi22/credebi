import { typeClasses } from './type-classes';

const PANEL_SURFACE = 'border border-border bg-surface';

export const PANEL_SHELL = 'border-border bg-surface rounded-panel shadow-lift';

export const PANEL_FRAME = `border ${PANEL_SHELL}`;

export const PANEL = `${PANEL_FRAME} p-2 wide:p-4`;

export const SIGN_IN_CARD = `${PANEL_SURFACE} rounded-card shadow-lift-card`;

export const PANEL_TITLE = `${typeClasses.title} text-text`;

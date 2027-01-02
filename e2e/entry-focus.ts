import { type Locator, type Page } from '@playwright/test';
import { bulkDay, bulkMemo } from './bulk-entries';
import { entryMenuButton, type Heading } from './entries';
import { type Surface } from './entry-surfaces';

export const ENOUGH_TO_SCROLL = 20;

export const bulkHeading = (index: number): Heading => ({ day: bulkDay(index), memo: bulkMemo(index) });

export const bulkRow = (page: Page, surface: Surface, index: number): Locator =>
  surface.entry(page, bulkHeading(index));

export const actionsOf = (page: Page, surface: Surface, index: number): Locator =>
  entryMenuButton(bulkRow(page, surface, index));

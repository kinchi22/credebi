import { type Locator, type Page } from '@playwright/test';
import { bulkMemo } from './bulk-entries';
import { entryMenuButton, type Heading } from './entries';
import { type Surface } from './entry-surfaces';

export const BULK_ENTRY_DAY = '2026-01-01';

export const bulkHeading = (index: number): Heading => ({ day: BULK_ENTRY_DAY, memo: bulkMemo(index) });

export const bulkRow = (page: Page, surface: Surface, index: number): Locator =>
  surface.entry(page, bulkHeading(index));

export const actionsOf = (page: Page, surface: Surface, index: number): Locator =>
  entryMenuButton(bulkRow(page, surface, index));

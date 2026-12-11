import type { Locator, Page } from '@playwright/test';
import { CATALOGUE } from './language';

export const FILL_DIFFERENCE = CATALOGUE.en.multiLineForm.fillDifference;

export const LARGEST_AMOUNT = String(Number.MAX_SAFE_INTEGER);

export const fillButton = (scope: Locator | Page, name: string = FILL_DIFFERENCE): Locator =>
  scope.getByRole('button', { name, exact: true });

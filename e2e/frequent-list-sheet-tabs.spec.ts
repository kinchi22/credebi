import { test } from '@playwright/test';
import { FREQUENT_LIST_PLACE } from './frequent-list-place';
import { dragCases } from './sheet-tab-drag-cases';
import { swipeCases } from './sheet-tab-swipe-cases';

test.beforeEach(() => {
  test.slow();
});

for (const { title, run } of [...swipeCases(FREQUENT_LIST_PLACE), ...dragCases(FREQUENT_LIST_PLACE)]) test(title, run);

import { expect, test, type Page } from '@playwright/test';
import {
  addAccount,
  addAccounts,
  addGroup,
  editAccount,
  grip,
  NO_GROUP,
  row,
  showEndedAccounts,
  showSettings,
} from './accounts';
import {
  assetsOf,
  editButton,
  endingNow,
  expectOwnOrder,
  named,
  signInWithOpenBooks,
} from './focus-after-save';

const SHORT_WINDOW = { width: 1280, height: 480 } as const;

const FILLERS = 14;

const fillers = (): string[] => Array.from({ length: FILLERS }, (_, index) => named(`Filler ${String(index)}`));

async function signInToAShortWindow(page: Page): Promise<void> {
  await page.setViewportSize(SHORT_WINDOW);
  await signInWithOpenBooks(page);
}

async function expectNewPlaceOutOfView(page: Page, from: string, destination: string): Promise<void> {
  await editButton(page, 'Assets', from).scrollIntoViewIfNeeded();
  await expect(grip(assetsOf(page), destination)).not.toBeInViewport();
}

async function expectFocusedInView(page: Page, name: string): Promise<void> {
  await expect(editButton(page, 'Assets', name)).toBeFocused();
  await expect(editButton(page, 'Assets', name)).toBeInViewport({ ratio: 1 });
}

test('focuses Edit on the row of an Account moved into an Account group, and brings the row into view', async ({ page }) => {
  await signInToAShortWindow(page);
  const moved = named('Moved');
  const group = named('Group');
  await addAccount(page, 'Assets', { name: moved });
  await addAccounts(page, 'Assets', fillers());
  await addGroup(page, 'Assets', { name: group });
  await showSettings(page);
  await expectNewPlaceOutOfView(page, moved, group);

  await editAccount(page, 'Assets', moved, { group });

  await expect(grip(row(assetsOf(page), group), moved)).toBeVisible();
  await expectFocusedInView(page, moved);
});

test('focuses Edit on the row of an Account moved out of an Account group, and brings the row into view', async ({ page }) => {
  await signInToAShortWindow(page);
  const group = named('Group');
  const moved = named('Moved');
  const filled = fillers();
  const last = filled.at(-1) ?? '';
  await addGroup(page, 'Assets', { name: group });
  await addAccount(page, 'Assets', { name: moved, group });
  await addAccounts(page, 'Assets', filled);
  await showSettings(page);
  await expectNewPlaceOutOfView(page, moved, last);

  await editAccount(page, 'Assets', moved, { group: NO_GROUP });

  await expectOwnOrder(assetsOf(page), [group, last, moved]);
  await expect(grip(row(assetsOf(page), group), moved)).toHaveCount(0);
  await expectFocusedInView(page, moved);
});

test('focuses Edit on the row of an Account moved between Account groups, and brings the row into view', async ({ page }) => {
  await signInToAShortWindow(page);
  const from = named('From');
  const to = named('To');
  const moved = named('Moved');
  await addGroup(page, 'Assets', { name: from });
  await addAccount(page, 'Assets', { name: moved, group: from });
  await addAccounts(page, 'Assets', fillers());
  await addGroup(page, 'Assets', { name: to });
  await showSettings(page);
  await expectNewPlaceOutOfView(page, moved, to);

  await editAccount(page, 'Assets', moved, { group: to });

  await expect(grip(row(assetsOf(page), to), moved)).toBeVisible();
  await expectFocusedInView(page, moved);
});

test('focuses Edit on the row of an Account that is moved and ended while ended Accounts are shown', async ({ page }) => {
  await signInWithOpenBooks(page);
  const moved = named('Moved');
  const group = named('Group');
  await addAccount(page, 'Assets', { name: moved, activeFrom: '2000-01-01' });
  await addGroup(page, 'Assets', { name: group });
  await showSettings(page);
  await showEndedAccounts(page).check();

  await editAccount(page, 'Assets', moved, { group, ...endingNow });

  await expect(grip(row(assetsOf(page), group), moved)).toBeVisible();
  await expect(editButton(page, 'Assets', moved)).toBeFocused();
});

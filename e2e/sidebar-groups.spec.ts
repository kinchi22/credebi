import { expect, test, type Locator, type Page } from '@playwright/test';
import { ASSISTANT, ASSISTANT_PATH } from './assistant';
import {
  ASSETS_AND_LIABILITIES_PATH,
  BUDGET_PATH,
  CONTACT_PATH,
  ENTRIES_PATH,
  ENTRY_SEARCH_PATH,
  INCOME_STATEMENT_PATH,
  INCOME_STATEMENT_TREND_PATH,
  SETTINGS_PATH,
  TREND_PATH,
} from './routes';
import { signIn } from './session';
import { menu, sidebar } from './sidebar';
import { PHONE, WIDE } from './viewport';

type PageLink = { readonly name: string; readonly path: string };

const GROUPS: readonly (readonly PageLink[])[] = [
  [
    { name: 'Entries', path: ENTRIES_PATH },
    { name: 'Entry search', path: ENTRY_SEARCH_PATH },
    { name: ASSISTANT.en.name, path: ASSISTANT_PATH },
  ],
  [
    { name: 'Income statement', path: INCOME_STATEMENT_PATH },
    { name: 'Income statement trend', path: INCOME_STATEMENT_TREND_PATH },
    { name: 'Budget', path: BUDGET_PATH },
  ],
  [
    { name: 'Assets and liabilities', path: ASSETS_AND_LIABILITIES_PATH },
    { name: 'Assets and liabilities trend', path: TREND_PATH },
  ],
];

const FOOT: readonly PageLink[] = [
  { name: 'Settings', path: SETTINGS_PATH },
  { name: 'Contact', path: CONTACT_PATH },
];

const SHORT_HEIGHT = 400;

const groups = (page: Page): Locator => sidebar(page).getByRole('list');

const settingsLink = (scope: Locator): Locator => scope.getByRole('link', { name: 'Settings', exact: true });

const signOut = (scope: Locator): Locator => scope.getByRole('button', { name: 'Sign out', exact: true });

async function expectLink(link: Locator, { name, path }: PageLink): Promise<void> {
  await expect(link).toHaveAccessibleName(name);
  await expect(link).toHaveAttribute('href', path);
}

async function expectGroupsAndFoot(page: Page): Promise<void> {
  await expect(groups(page)).toHaveCount(GROUPS.length);
  for (const [index, group] of GROUPS.entries()) {
    const links = groups(page).nth(index).getByRole('link');
    await expect(links).toHaveCount(group.length);
    for (const [position, link] of group.entries()) {
      await expectLink(links.nth(position), link);
    }
  }

  const pages = [...GROUPS.flat(), ...FOOT];
  const controls = sidebar(page).getByRole('link').or(signOut(sidebar(page)));
  await expect(controls).toHaveCount(pages.length + 1);
  for (const [position, link] of pages.entries()) {
    await expectLink(controls.nth(position), link);
  }
  await expect(controls.nth(pages.length)).toHaveAccessibleName('Sign out');

  for (const { name } of FOOT) {
    await expect(groups(page).getByRole('link', { name, exact: true })).toHaveCount(0);
  }
  await expect(signOut(groups(page))).toHaveCount(0);
}

async function wheelToSignOut(page: Page): Promise<void> {
  const navigation = sidebar(page);
  await expect(navigation.getByRole('link', { name: 'Entries', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(signOut(navigation)).not.toBeInViewport();

  await navigation.hover({ position: { x: 20, y: SHORT_HEIGHT / 2 } });
  await page.mouse.wheel(0, WIDE.height);

  await expect(signOut(navigation)).toBeInViewport({ ratio: 1 });
}

test('holds the links in three lists beside the page, with Settings, Contact and Sign out after them and in none', async ({ page }) => {
  await signIn(page);

  await expectGroupsAndFoot(page);
});

test('has the same three lists and foot in the drawer behind Menu at 390px', async ({ page }) => {
  await signIn(page);
  await page.setViewportSize(PHONE);

  await menu(page).click();

  await expectGroupsAndFoot(page);
});

test('marks Settings, outside every list, as the current page on /settings', async ({ page }) => {
  await signIn(page);

  await page.goto(SETTINGS_PATH);

  await expect(groups(page)).toHaveCount(GROUPS.length);
  await expect(settingsLink(sidebar(page))).toHaveAttribute('aria-current', 'page');
  await expect(settingsLink(groups(page))).toHaveCount(0);
});

test('scrolls to Sign out in a short window, beside the page and in the drawer at 390px', async ({ page }) => {
  await signIn(page);

  await page.setViewportSize({ width: WIDE.width, height: SHORT_HEIGHT });
  await wheelToSignOut(page);

  await page.setViewportSize({ width: PHONE.width, height: SHORT_HEIGHT });
  await menu(page).click();
  await wheelToSignOut(page);
});

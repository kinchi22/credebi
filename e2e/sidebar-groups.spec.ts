import { expect, test, type Locator, type Page } from '@playwright/test';
import { SETTINGS_PATH } from './routes';
import { wheel } from './scroll-input';
import { signIn } from './session';
import {
  menu,
  settingsLinkIn,
  sidebar,
  SIDEBAR_FOOT,
  SIDEBAR_GROUPS,
  signOutButton,
  type SidebarPage,
} from './sidebar';
import { PHONE, WIDE } from './viewport';

const SHORT_HEIGHT = 400;

const groups = (page: Page): Locator => sidebar(page).getByRole('list');

async function expectLink(link: Locator, { name, path }: SidebarPage): Promise<void> {
  await expect(link).toHaveAccessibleName(name);
  await expect(link).toHaveAttribute('href', path);
}

async function expectGroupsAndFoot(page: Page): Promise<void> {
  await expect(groups(page)).toHaveCount(SIDEBAR_GROUPS.length);
  for (const [index, group] of SIDEBAR_GROUPS.entries()) {
    const list = groups(page).nth(index);
    await expect(list.getByRole('listitem')).toHaveCount(group.length);
    await expect(list.getByRole('link')).toHaveCount(group.length);
    for (const [position, link] of group.entries()) {
      await expectLink(list.getByRole('link').nth(position), link);
    }
  }

  const grouped = SIDEBAR_GROUPS.flat().length;
  const beforeSignOut = grouped + SIDEBAR_FOOT.length;
  const controls = sidebar(page).getByRole('link').or(signOutButton(sidebar(page)));
  await expect(controls).toHaveCount(beforeSignOut + 1);
  for (const [position, link] of SIDEBAR_FOOT.entries()) {
    await expectLink(controls.nth(grouped + position), link);
  }
  await expect(controls.nth(beforeSignOut)).toHaveAccessibleName('Sign out');

  for (const { name } of SIDEBAR_FOOT) {
    await expect(groups(page).getByRole('link', { name, exact: true })).toHaveCount(0);
  }
  await expect(signOutButton(groups(page))).toHaveCount(0);
}

async function wheelToSignOut(page: Page): Promise<void> {
  const navigation = sidebar(page);
  await expect(navigation.getByRole('link', { name: 'Entries', exact: true })).toBeInViewport({ ratio: 1 });
  await expect(signOutButton(navigation)).not.toBeInViewport();

  await wheel(page, { x: 20, y: SHORT_HEIGHT / 2 }, WIDE.height);

  await expect(signOutButton(navigation)).toBeInViewport({ ratio: 1 });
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

  await expect(groups(page)).toHaveCount(SIDEBAR_GROUPS.length);
  await expect(settingsLinkIn(sidebar(page))).toHaveAttribute('aria-current', 'page');
  await expect(sidebar(page).locator('[aria-current="page"]')).toHaveCount(1);
  await expect(settingsLinkIn(groups(page))).toHaveCount(0);
});

test('scrolls to Sign out in a short window, beside the page and in the drawer at 390px', async ({ page }) => {
  await signIn(page);

  await page.setViewportSize({ width: WIDE.width, height: SHORT_HEIGHT });
  await wheelToSignOut(page);

  await page.setViewportSize({ width: PHONE.width, height: SHORT_HEIGHT });
  await menu(page).click();
  await wheelToSignOut(page);
});

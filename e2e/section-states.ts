import { expect, type Locator, type Page } from '@playwright/test';

const main = (page: Page): Locator => page.getByRole('main');

export const busySections = (page: Page): Locator => page.locator('[aria-busy="true"]');

export const visibleBusySections = (page: Page): Locator => busySections(page).filter({ visible: true });

export async function openSettled(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  await expect(busySections(page)).toHaveCount(0);
}

export const loadingMessages = (scope: Page | Locator): Locator => scope.getByRole('status');

export const statusSaying = (page: Page, text: string | RegExp): Locator =>
  page.getByRole('status').filter({ hasText: text });

export const SECTION_NOT_LOADED = 'section could not be loaded';

export const entriesNotLoaded = (page: Page): Locator => statusSaying(page, /could not be loaded/i);

export const skeletonBlocks = (section: Locator): Locator => section.locator('[aria-hidden="true"]');

export const tryAgain = (page: Page, label = 'Try again'): Locator =>
  main(page).getByRole('button', { name: label, exact: true });

export const sectionError = (page: Page): Locator => main(page).getByRole('alert');

export async function expectClosedWithSectionError(page: Page, dialog: Locator): Promise<void> {
  await expect(sectionError(page)).toBeVisible();
  await expect(dialog).toBeHidden();
}

const PLACEHOLDER_ROLES = [
  'row',
  'cell',
  'columnheader',
  'rowheader',
  'table',
  'list',
  'listitem',
  'textbox',
  'combobox',
  'button',
  'radio',
  'checkbox',
  'link',
  'img',
  'application',
];

export async function expectOnlyLoadingMessageExposed(section: Locator): Promise<void> {
  await expect(loadingMessages(section)).toHaveCount(1);
  const exposed = (await section.ariaSnapshot()).split('\n').map((line) => line.trim());
  for (const role of PLACEHOLDER_ROLES) {
    expect(
      exposed.filter((line) => line.startsWith(`- ${role}`)),
      `the loading section exposes no ${role}`,
    ).toEqual([]);
  }
}

const ANNOUNCEMENTS = '__alertAnnouncements';

export async function countAnnouncements(page: Page, message: string): Promise<() => Promise<unknown>> {
  await page.evaluate(`(() => {
    const announces = (node) => {
      if (!(node.textContent ?? '').includes(${JSON.stringify(message)})) return false;
      const element = node instanceof Element ? node : node.parentElement;
      return element !== null && (element.closest('[role="alert"]') !== null || element.querySelector('[role="alert"]') !== null);
    };
    window[${JSON.stringify(ANNOUNCEMENTS)}] = 0;
    new MutationObserver((records) => {
      const put = records.flatMap((record) => record.type === 'characterData' ? [record.target] : Array.from(record.addedNodes));
      if (put.some(announces)) window[${JSON.stringify(ANNOUNCEMENTS)}] += 1;
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  })()`);
  return () => page.evaluate(`window[${JSON.stringify(ANNOUNCEMENTS)}]`);
}

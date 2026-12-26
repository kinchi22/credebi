import { expect, test, type Page } from '@playwright/test';
import { signInWithSeededEntries } from './progressive-pages';
import { shownOn } from './search-pending';
import { sectionError } from './section-states';
import { activate, EVERY_SECTION, holdRefresh, idleButton, LABELS, openFailed, UNAVAILABLE } from './try-again';

async function recordAnnouncements(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(`((message) => {
    window.announcements = 0;
    const alertOf = (node) => (node instanceof Element ? node : node.parentElement)?.closest('[role="alert"]');
    const says = (alert) => alert !== null && alert !== undefined && alert.textContent.includes(message);
    new MutationObserver((records) => {
      for (const record of records) {
        const changed = record.type === 'childList' ? [...record.addedNodes] : [record.target];
        for (const node of changed) {
          const inside = node instanceof Element ? [...node.querySelectorAll('[role="alert"]')] : [];
          if (says(alertOf(node)) || inside.some(says)) window.announcements += 1;
        }
      }
    }).observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['role'],
    });
  })(${JSON.stringify(UNAVAILABLE)})`);
  return async () => Number(await page.evaluate('window.announcements'));
}

for (const section of EVERY_SECTION) {
  const kept = section.sort === 'output' ? ', with focus still on it' : '';

  test(`${section.page}: when ${section.id} fails again, the error is announced again and the button is back to normal${kept}`, async ({ page }) => {
    await signInWithSeededEntries(page);
    await openFailed(page, [section]);
    const held = await holdRefresh(page);
    await activate(idleButton(page), 'Enter');
    await expect.poll(held.sent).toBe(1);
    const announced = await recordAnnouncements(page);

    await held.release();

    await expect.poll(announced).toBeGreaterThan(0);
    await expect(sectionError(page)).toContainText(UNAVAILABLE);
    await expect(idleButton(page)).toHaveCount(1);
    await expect(idleButton(page)).not.toHaveAttribute('aria-disabled', 'true');
    await expect(idleButton(page)).toBeEnabled();
    await expect.poll(() => shownOn(idleButton(page), LABELS.en)).toEqual({ label: true, icon: false });
    if (section.sort === 'output') await expect(idleButton(page)).toBeFocused();
  });
}

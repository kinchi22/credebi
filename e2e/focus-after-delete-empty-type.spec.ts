import { expect, test } from '@playwright/test';
import { accountType, addAccount, addGroup, bandAddButton, grips, remove, type Kind } from './accounts';
import { addEndedAccount, expectGone, named, showEmptiedEquity } from './focus-after-save';

const ONLY_ROWS: readonly (readonly [kind: Kind, noun: string, add: typeof addAccount | typeof addGroup])[] = [
  ['account', 'Account', addAccount],
  ['group', 'Account group', addGroup],
];

for (const [kind, noun, add] of ONLY_ROWS) {
  test(`focuses the Band's + Account after the only row of an Account type, an ${noun}, is deleted`, async ({ page }) => {
    const doomed = named('Doomed');
    await showEmptiedEquity(page, () => add(page, 'Equity', { name: doomed }));
    const equity = accountType(page, 'Equity');
    await expect(grips(equity)).toHaveCount(1);

    await remove(page, 'Equity', doomed, kind);

    await expectGone(equity, doomed);
    await expect(grips(equity)).toHaveCount(0);
    await expect(bandAddButton(page, 'Equity', 'account')).toBeFocused();
  });
}

test("focuses the Band's + Account when the only row left in the Account type is an ended Account that is not shown", async ({ page }) => {
  const doomed = named('Doomed');
  await showEmptiedEquity(page, async () => {
    await addAccount(page, 'Equity', { name: doomed });
    await addEndedAccount(page, 'Equity', named('Ended'));
  });
  const equity = accountType(page, 'Equity');
  await expect(grips(equity)).toHaveCount(1);

  await remove(page, 'Equity', doomed);

  await expectGone(equity, doomed);
  await expect(grips(equity)).toHaveCount(0);
  await expect(bandAddButton(page, 'Equity', 'account')).toBeFocused();
});

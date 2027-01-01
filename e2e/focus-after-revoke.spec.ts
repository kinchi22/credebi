import { connect, expect, test } from './oauth';
import { SETTINGS_PATH } from './routes';
import { signIn } from './session';
import { addConnectionButton, connectionItems, revokeConnection, startConnectingButton } from './settings';

test('focuses Add connection after a Connection is revoked while another is left', async ({ page, request, client, otherClient }) => {
  await signIn(page);
  await connect(page, request, client);
  await connect(page, request, otherClient);
  await page.goto(SETTINGS_PATH);
  const item = connectionItems(page, client.name);

  await revokeConnection(item, client.name);

  await expect(item).toHaveCount(0);
  await expect(connectionItems(page, otherClient.name)).toBeVisible();
  await expect(addConnectionButton(page)).toBeFocused();
});

test("focuses the empty state's primary button after the last Connection is revoked", async ({ page, request, client }) => {
  await signIn(page);
  await connect(page, request, client);
  await page.goto(SETTINGS_PATH);
  const item = connectionItems(page, client.name);

  await revokeConnection(item, client.name);

  await expect(item).toHaveCount(0);
  await expect(startConnectingButton(page)).toBeFocused();
});

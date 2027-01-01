import { expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { connect, type McpClient } from './oauth';
import { SETTINGS_PATH } from './routes';
import { signIn } from './session';
import { connectionItems, revokeConnectionButton, revokeDialog } from './settings';

export async function askToRevoke(
  page: Page,
  request: APIRequestContext,
  client: McpClient,
  ...others: readonly McpClient[]
): Promise<{ readonly item: Locator; readonly dialog: Locator }> {
  await signIn(page);
  for (const each of [client, ...others]) await connect(page, request, each);
  await page.goto(SETTINGS_PATH);
  const item = connectionItems(page, client.name);
  await revokeConnectionButton(item, client.name).click();
  const dialog = revokeDialog(page);
  await expect(dialog).toBeVisible();
  return { item, dialog };
}

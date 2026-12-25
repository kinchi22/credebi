import { documentLanguage, signUpAfterChoosing } from './language';
import {
  authorizePath,
  connect,
  consentPage,
  expect,
  newAuthorization,
  SCOPE_WORDS,
  test,
} from './oauth';
import { SETTINGS_PATH } from './routes';
import { connectionItems } from './settings';

for (const language of ['en', 'ko', 'ja'] as const) {
  test(`says on the consent page what each scope grants, in ${language}`, async ({ page, baseURL, client }) => {
    await signUpAfterChoosing(page, language);

    await page.goto(authorizePath(newAuthorization(client, baseURL)));

    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    await expect(consentPage(page).getByRole('listitem')).toHaveText([...SCOPE_WORDS[language]]);
  });

  test(`says at \`/settings\` what each scope grants, in ${language}`, async ({ page, request, client }) => {
    await signUpAfterChoosing(page, language);
    await connect(page, request, client);

    await page.goto(SETTINGS_PATH);

    await expect(documentLanguage(page)).toHaveAttribute('lang', language);
    const item = connectionItems(page, client.name);
    await expect(item).toHaveCount(1);
    for (const words of SCOPE_WORDS[language]) await expect(item).toContainText(words);
  });
}

import { expect, test } from '@playwright/test';
import { sourceLink } from './landing';
import { chooseWithSwitch, languageSwitch, signUpAfterChoosing, type Language } from './language';
import {
  agreementNotice,
  effectiveDate,
  expectEffectiveDate,
  expectLanguageSwitchShown,
  expectLegalPageIn,
  LEGAL_PAGES,
  LEGAL_PATH,
  legalLink,
} from './legal-pages';
import { SETTINGS_PATH, SIGN_IN_URL } from './routes';
import { signIn } from './session';

const LANGUAGES: readonly Language[] = ['en', 'ko', 'ja'];

for (const which of LEGAL_PAGES) {
  test(`opens the ${which} page from the Landing page footer for a signed-out visitor`, async ({ page }) => {
    await page.goto('/');

    const footer = page.getByRole('contentinfo');
    await expect(sourceLink(page, 'en')).toBeVisible();
    await legalLink(footer, 'en', which).click();

    await expectLegalPageIn(page, 'en', which);
  });

  test(`opens the ${which} page from the sign-in page for a signed-out visitor`, async ({ page }) => {
    await page.goto('/sign-in');

    await legalLink(page, 'en', which).first().click();

    await expectLegalPageIn(page, 'en', which);
  });

  test(`opens the ${which} page from Settings for a signed-in User`, async ({ page }) => {
    await signIn(page);
    await page.goto(SETTINGS_PATH);

    await legalLink(page.getByRole('main'), 'en', which).click();

    await expectLegalPageIn(page, 'en', which);
  });

  test(`shows a signed-out visitor the ${which} page without redirecting to sign-in`, async ({ page }) => {
    await page.goto(LEGAL_PATH[which]);

    await expectLegalPageIn(page, 'en', which);
    await expect(page).not.toHaveURL(SIGN_IN_URL);
  });

  test(`shows a signed-in User the ${which} page without redirecting`, async ({ page }) => {
    await signIn(page);

    await page.goto(LEGAL_PATH[which]);

    await expectLegalPageIn(page, 'en', which);
  });

  test(`shows an effective date on the ${which} page`, async ({ page }) => {
    await page.goto(LEGAL_PATH[which]);

    await expectEffectiveDate(page);
  });

  test(`shows the Language switch on the ${which} page to a signed-out visitor`, async ({ page }) => {
    await page.goto(LEGAL_PATH[which]);

    await expectLanguageSwitchShown(page, 'en');
  });

  test(`shows no Language switch on the ${which} page to a signed-in User`, async ({ page }) => {
    await signIn(page);

    await page.goto(LEGAL_PATH[which]);

    await expectLegalPageIn(page, 'en', which);
    await expect(languageSwitch(page, 'en')).toHaveCount(0);
  });

  for (const language of LANGUAGES) {
    test(`renders the ${which} page in ${language} for a signed-out visitor, with the document declaring it`, async ({ page }) => {
      await page.goto(LEGAL_PATH[which]);
      if (language !== 'en') {
        await languageSwitch(page, 'en').click();
        await page.getByRole('menuitemradio', { name: { en: 'English', ko: '\uD55C\uAD6D\uC5B4', ja: '\u65E5\u672C\u8A9E' }[language], exact: true }).click();
      }

      await expectLegalPageIn(page, language, which);
      await expect(effectiveDate(page)).toBeVisible();
    });

    test(`renders the ${which} page in ${language} for a signed-in User, with the document declaring it`, async ({ page }) => {
      await signUpAfterChoosing(page, language);

      await page.goto(LEGAL_PATH[which]);

      await expectLegalPageIn(page, language, which);
      await expect(effectiveDate(page)).toBeVisible();
    });
  }
}

for (const language of LANGUAGES) {
  test(`tells a signed-out visitor at sign-in in ${language} that signing in means agreeing to both pages, each linked`, async ({ page }) => {
    await page.goto('/sign-in');
    if (language !== 'en') await chooseWithSwitch(page, 'en', language);

    await expect(agreementNotice(page, language)).toBeVisible();
    for (const which of LEGAL_PAGES) {
      await expect(legalLink(agreementNotice(page, language), language, which)).toBeVisible();
    }
  });
}

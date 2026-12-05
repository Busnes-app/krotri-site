import { test, expect } from '@playwright/test';

const pages = ['index', 'pricing', 'compare', 'founders', 'eula', 'privacy', 'refund', '404'];

for (const surface of pages) {
  test(`${surface} has no retired mail provider claims`, async ({ page }) => {
    await page.goto(`/${surface}.html`);
    expect(await page.content()).not.toMatch(/\b(?:AWS|Amazon|SES|SNS)\b|EU email provider|outbound mail delivery in the EU/i);
  });
}

for (const surface of ['index', 'pricing', 'privacy', 'eula']) {
  test(`${surface} distinguishes customer mail from system email and recovery`, async ({ page }) => {
    await page.goto(`/${surface}.html`);
    const content = page.locator('main');
    await expect(content).toContainText('Mail to recipients outside Krotri is sent from Krotri’s own mail servers');
    await expect(content).toContainText('System email goes through Twilio Email; recovery texts and calls go through Twilio Verify.');
  });
}

test('privacy names Twilio and the international transfer scope', async ({ page }) => {
  await page.goto('/privacy.html');
  const recipients = page.locator('#recipients + p + p');
  await expect(recipients).toContainText('Twilio (US) for system email through Twilio Email and recovery texts and calls through Twilio Verify');
  await expect(recipients).toContainText('Cloudflare, Inc., and Twilio are established in the United States');
  await expect(recipients).toContainText('the email addresses, phone numbers, and messages used for system email and recovery, may be processed outside the EEA, UK, or Switzerland');
});

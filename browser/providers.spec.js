import { test, expect } from '@playwright/test';

// Amazon Route 53 holds the public DNS keys for customers' own domains. It is not a mail provider.
const dkimDnsTexts = [
  'through Amazon Route 53, a DNS service of Amazon Web Services, Inc.,',
  'Amazon does not receive your mail, name or address from us.',
  'Amazon Web Services, Inc. (USA) for the public DNS keys that sign mail from customers’ own domains',
  'Cloudflare, Inc., Amazon Web Services, Inc., and Twilio are established in the United States',
];

const pages = ['index', 'pricing', 'compare', 'founders', 'eula', 'privacy', 'refund', '404'];

for (const surface of pages) {
  test(`${surface} has no retired mail provider claims`, async ({ page }) => {
    await page.goto(`/${surface}.html`);
    let content = await page.content();
    if (surface === 'privacy') {
      for (const text of dkimDnsTexts) {
        expect(content).toContain(text);
        content = content.replace(text, '');
      }
    }
    expect(content).not.toMatch(/\b(?:AWS|Amazon|SES|SNS)\b|EU email provider|outbound mail delivery in the EU/i);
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
  await expect(recipients).toContainText('Cloudflare, Inc., Amazon Web Services, Inc., and Twilio are established in the United States');
  await expect(recipients).toContainText('the email addresses, phone numbers, and messages used for system email and recovery, may be processed outside the EEA, UK, or Switzerland');
});

test('privacy links UTPCPL and PA Attorney General complaint path', async ({ page }) => {
  await page.goto('/privacy.html');
  const rights = page.locator('#rights + p');
  await expect(rights.locator('a', { hasText: 'Pennsylvania Unfair Trade Practices and Consumer Protection Law (UTPCPL)' })).toHaveAttribute(
    'href',
    'https://www.pa.gov/content/dam/copapwp-pagov/en/health/documents/topics/documents/laws-and-regulations/Unfair_Trade_Act.pdf'
  );
  await expect(rights).toContainText(
    'If you do not have a local data protection supervisory authority, you may lodge a complaint, regardless of your location, under the UTPCPL by contacting the PA Attorney General’s Office.'
  );
  await expect(rights.locator('a', { hasText: 'PA Attorney General’s Office' })).toHaveAttribute(
    'href',
    'https://www.attorneygeneral.gov/submit-a-complaint/'
  );
});

test('privacy commits to direct notification and consent before policy changes', async ({ page }) => {
  await page.goto('/privacy.html');
  const changes = page.locator('#changes + p');
  await expect(changes).toContainText(
    'The effective date identifies the applicable version. We will communicate changes to this policy by way of a direct notification before they take effect and obtain consent.'
  );
});

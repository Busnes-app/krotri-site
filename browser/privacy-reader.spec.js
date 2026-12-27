import { test, expect } from '@playwright/test';

const SECTION_IDS = [
  'scope',
  'roles',
  'data',
  'access',
  'recipients',
  'retention',
  'rights',
  'changes',
];

async function scrollThroughPolicy(page) {
  for (const id of SECTION_IDS) {
    await page.locator(`#${id}`).scrollIntoViewIfNeeded();
    await page.evaluate(() => window.dispatchEvent(new Event('scroll')));
  }
  await page.locator('.policy-layout article > :last-child').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.dispatchEvent(new Event('scroll')));
}

test('privacy reader thank-you note stays hidden until every section is read for the minimum time', async ({ page }) => {
  await page.clock.install();
  const requests = [];
  page.on('request', req => requests.push(req.url()));

  await page.goto('/privacy.html');
  const note = page.locator('#privacy-reader-note');

  // Hidden on initial load.
  await expect(note).toHaveCount(0);

  // Jumping straight to the bottom without reading all sections does not reveal it even past 45s.
  await page.locator('#changes').scrollIntoViewIfNeeded();
  await page.locator('.policy-layout article > :last-child').scrollIntoViewIfNeeded();
  await page.evaluate(() => window.dispatchEvent(new Event('scroll')));
  await page.clock.runFor(50000);
  await expect(note).toHaveCount(0);

  // Fresh load: scrolling through every section quickly (< 45s) still keeps it hidden.
  await page.goto('/privacy.html');
  await scrollThroughPolicy(page);
  await page.clock.runFor(20000);
  await expect(note).toHaveCount(0);

  // Crossing the 45-second minimum reading time reveals the thank-you offer.
  await page.clock.runFor(26000);
  await expect(note).toBeVisible();
  await expect(note).toContainText('Thank you for reading');
  await expect(note).toContainText('one free month of service on a new yearly Krotri subscription');
  await expect(note).toContainText('when you start a new yearly subscription');
  await expect(note).toContainText('stacking on top of all other discounts');
  const link = note.locator('a[href^="mailto:support@krotri.com"]');
  await expect(link).toBeVisible();

  // Zero cookies, zero localStorage writes, zero third-party network calls.
  const cookies = await page.context().cookies();
  expect(cookies).toHaveLength(0);
  const storageLen = await page.evaluate(() => window.localStorage.length);
  expect(storageLen).toBe(0);
  for (const url of requests) {
    expect(url.startsWith('http://127.0.0.1:18082/')).toBe(true);
  }
});

test('privacy reader timer pauses while the tab is hidden', async ({ page }) => {
  await page.clock.install();
  await page.goto('/privacy.html');
  await scrollThroughPolicy(page);

  // Simulate backgrounding the tab after 10 seconds of reading.
  await page.clock.runFor(10000);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });

  // 60 seconds in a background tab must not unlock the note.
  await page.clock.runFor(60000);
  await expect(page.locator('#privacy-reader-note')).toHaveCount(0);

  // Returning to the tab and reading the remaining 35 seconds unlocks it.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(36000);
  await expect(page.locator('#privacy-reader-note')).toBeVisible();
});

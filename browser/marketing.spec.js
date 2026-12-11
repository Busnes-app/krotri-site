import { test, expect } from '@playwright/test';

for (const width of [390, 1280]) {
  test.describe(`Marketing controls at ${width}px`, () => {
    test.use({ viewport: { width, height: 844 }, hasTouch: width === 390, reducedMotion: 'reduce' });

    const select = async (page, id) => {
      const label = page.locator(`label[for="${id}"]`);
      if (width === 390) await label.tap();
      else await label.click();
      await expect(page.locator(`#${id}`)).toBeChecked();
    };

    test('hosting choice, app map, tour and FAQ', async ({ page }) => {
      await page.goto('/index.html');
      await select(page, 'hosting-self');
      await expect(page.getByRole('link', { name: 'Setup guide' })).toBeVisible();
      await page.keyboard.press('ArrowLeft');
      await expect(page.locator('.who-panel-zentri .button')).toBeVisible();

      const apps = ['mail', 'contacts', 'cal', 'tasks', 'notes', 'drive', 'chat', 'vault'];
      for (const app of apps) {
        await select(page, `suite-${app}`);
        await expect(page.locator(`.suite-note-${app}`)).toBeVisible();
      }
      await page.locator('.rail-tabs a[href="#apps"]').click();
      for (const app of apps) {
        await select(page, `app-${app}`);
        await expect(page.locator('.tour-shots figure:visible')).toHaveCount(1);
        await expect(page.locator(`.shot-${app} figcaption`)).toBeVisible();
        await expect(page.locator(`.shot-${app} img`)).toHaveJSProperty('naturalWidth', 1440);
      }
      const question = page.locator('#questions details').first();
      await question.locator('summary').click();
      await expect(question).toHaveJSProperty('open', true);
      await page.keyboard.press('Enter');
      await expect(question).toHaveJSProperty('open', false);
    });

    test('annual and monthly rates follow the billing choice', async ({ page }) => {
      for (const surface of ['pricing', 'founders']) {
        await page.goto(`/${surface}.html`);
        const rate = page.locator('.price-figure:visible').first();
        const annual = surface === 'pricing' ? '$59.90' : '$44.93';
        await expect(rate).toContainText(annual);
        await select(page, 'billing-monthly');
        await expect(rate).toContainText('$5.99');
        await select(page, 'billing-annual');
        await expect(rate).toContainText(annual);
      }
    });
  });
}

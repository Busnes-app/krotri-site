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
        const local = page.locator('.price-local:visible').first();
        await expect(local).toHaveText(surface === 'pricing' ? '€59.90 or £49.90/yrincl. VAT' : '€44.93 or £37.42/yrincl. VAT');
        await select(page, 'billing-monthly');
        await expect(rate).toContainText('$5.99');
        await expect(local).toHaveText('€5.99 or £4.99/moincl. VAT');
        await select(page, 'billing-annual');
        await expect(rate).toContainText(annual);
      }
    });
  });
}

for (const width of [390, 960, 1280]) {
  test(`comparison keeps each answer with its provider at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/compare.html');
    const providers = ['Krotri', 'Proton', 'Tuta', 'mailbox.org', 'Fastmail', 'Aster Mail', 'Secria Mail'];
    const tables = page.locator('main table');
    await expect(tables).toHaveCount(4);
    for (const table of await tables.all()) {
      await expect(table.locator('thead th')).toHaveText(['Feature', ...providers]);
      const labels = await table.locator('tbody tr').evaluateAll(rows =>
        rows.map(row => Array.from(row.querySelectorAll('td'), cell => cell.dataset.label))
      );
      for (const row of labels) expect(row).toEqual(providers);
    }
    const freeTier = page.locator('#prices tbody tr').first();
    await expect(freeTier.locator('th')).toHaveText('Free tier');
    await expect(freeTier.getByRole('img')).toHaveText(['✕', '✓', '✓', '✕', '✕', '✓', '✓']);
    const aster = page.locator('#apps td[data-label="Aster Mail"]');
    await expect(aster.getByRole('img', { name: 'Yes' })).toHaveText(Array(4).fill('✓'));
    await expect(aster.getByRole('img', { name: 'No' })).toHaveText(Array(5).fill('✕'));
    await expect(aster.filter({ hasText: 'Public beta' })).toBeVisible();
    await expect(aster.filter({ hasText: 'In the Calendar beta' })).toBeVisible();
    const secria = page.locator('#apps td[data-label="Secria Mail"]');
    await expect(secria.getByRole('img', { name: 'Yes' })).toHaveText(Array(4).fill('✓'));
    await expect(secria.getByRole('img', { name: 'No' })).toHaveText(Array(4).fill('✕'));
    await expect(secria.filter({ hasText: 'Early access' })).toBeVisible();
    await expect(page.locator('td').filter({ hasText: /^(Yes|No)\b/ })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}

test('Krotri is highlighted consistently across comparison sections and themes', async ({ page }) => {
  await page.goto('/compare.html');
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const tables = page.locator(':is(#apps, #trust, #prices) .compare-table');
      const highlights = await tables.evaluateAll(tables => tables.map(table => {
        const header = getComputedStyle(table.querySelector('thead th:nth-child(2)'));
        const cells = [...table.querySelectorAll('td[data-label="Krotri"]')];
        return {
          header: header.backgroundColor,
          fills: [...new Set(cells.map(cell => getComputedStyle(cell).backgroundColor))],
          marked: cells.every(cell => {
            const style = getComputedStyle(cell);
            return style.backgroundColor !== getComputedStyle(cell.nextElementSibling).backgroundColor
              && parseFloat(style.borderInlineStartWidth) > 0;
          }),
        };
      }));
      const [apps, trust, prices] = highlights;
      expect(apps.marked).toBe(true);
      expect(apps.fills).toHaveLength(1);
      expect(apps.header).not.toBe('rgba(0, 0, 0, 0)');
      expect(trust).toEqual(apps);
      expect(prices).toEqual(apps);
    }
  }
});

test('headings and tables fit with enlarged text on phones and tablets', async ({ page }) => {
  for (const name of ['index', 'pricing', 'architecture', 'founders', 'privacy', 'refund', 'eula', '404']) {
    await page.goto('/' + name + '.html');
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
      const overflow = await page.locator('main :is(h1, h2, th, td, .billing-bar)').evaluateAll(elements =>
        elements.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.innerText)
      );
      expect(overflow, name + ' at ' + width).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(width);
      const wrapped = await page.locator('.price-figure:visible, .tour-list strong').evaluateAll(elements =>
        elements.filter(el => el.offsetHeight > parseFloat(getComputedStyle(el).lineHeight) * 1.5)
          .map(el => el.innerText)
      );
      expect(wrapped, name + ' at ' + width).toEqual([]);
    }
  }
});

test('comparison rates stay together at different text sizes', async ({ page }) => {
  await page.goto('/compare.html');
  await page.evaluate(() => document.fonts.ready);
  for (const [width, size] of [[1440, 100], [768, 200], [390, 100], [320, 200]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.evaluate(size => { document.documentElement.style.fontSize = size + '%'; }, size);
    const overflow = await page.locator('.compare-table :is(th, td)').evaluateAll(cells =>
      cells.filter(cell => cell.scrollWidth > cell.clientWidth + 1).map(cell => cell.innerText)
    );
    expect(overflow).toEqual([]);
    const splitRates = await page.locator('#prices .rate').evaluateAll(rates => {
      const range = document.createRange();
      return rates.filter(rate => {
        range.selectNodeContents(rate);
        return range.getClientRects().length !== 1;
      }).map(rate => rate.textContent);
    });
    expect(splitRates).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});

test('Krotri comparison distinguishes planned encryption from its limits', async ({ page }) => {
  await page.goto('/compare.html');
  const krotri = (feature) => page.locator('#encryption tbody tr')
    .filter({ has: page.getByRole('rowheader', { name: feature, exact: true }) })
    .locator('td[data-label="Krotri"]');

  await expect(page.locator('.hero-description')).toContainText('planned launch');
  await expect(krotri('Drive')).toContainText(/end-to-end for all files.*folder names/i);
  await expect(krotri('Office documents, spreadsheets, and presentations')).toContainText(/CryptPad.*testing/);
  await expect(krotri('Calendar')).toContainText(/times.*visible.*Invitations.*aren’t available yet/);
  await expect(krotri('Tasks')).toContainText(/due dates.*completion status.*visible/i);
  await expect(krotri('Voice and video calls')).toContainText(/between members.*guests.*transport encryption only/);
  await expect(krotri('Password vaults')).toContainText('account’s encryption key or a master password');
  await expect(page.locator('#trust a[href="https://github.com/Busnes-app/KyVault-web"]')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/Euro-Office|only inside vaults|web frontend is not public/);
});

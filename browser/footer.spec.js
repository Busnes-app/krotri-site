import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const brand = JSON.parse(await readFile(new URL('../brand/brand-build.json', import.meta.url)));
const pages = ['index', 'pricing', 'compare', 'founders', 'eula', 'privacy', 'refund', '404'];

async function verify(page, zoom) {
  const footer = page.locator('.ky-legal-footer');
  const line = footer.locator('.ky-legal-line');
  await expect(footer).toHaveCount(1);
  await expect(footer).toHaveCSS('container-type', 'inline-size');
  expect(await line.textContent()).toBe(brand.strings.operatorLine);
  for (const [name, href] of [['EULA', brand.legal.eula], ['Privacy Policy', brand.legal.privacy]]) {
    const link = footer.getByRole('link', { name, exact: true });
    await expect(link).toHaveAttribute('href', href);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await page.keyboard.press('Tab');
    await link.focus();
    await expect(link).toHaveCSS('outline-style', 'solid');
  }
  await page.evaluate(() => document.fonts.ready);
  const metrics = await line.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const footer = el.closest('.ky-legal-footer');
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const luminance = color => {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255)
        .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
        .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    };
    const [ink, bg] = [luminance(getComputedStyle(el).color), luminance(getComputedStyle(footer).backgroundColor)];
    return {
      lines: range.getClientRects().length,
      bottomGap: document.documentElement.scrollHeight - (footer.getBoundingClientRect().bottom + scrollY),
      bottom: footer.getBoundingClientRect().bottom + scrollY,
      linksBottom: footer.querySelector('.ky-legal-links').getBoundingClientRect().bottom,
      lineTop: el.getBoundingClientRect().top,
      clipped: el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
      left: el.getBoundingClientRect().left, right: el.getBoundingClientRect().right,
      size: parseFloat(getComputedStyle(el).fontSize),
      contrast: (Math.max(ink, bg) + .05) / (Math.min(ink, bg) + .05),
    };
  });
  if (!zoom) expect(metrics.lines).toBe(1);
  expect(metrics.clipped).toBe(false);
  expect(metrics.left).toBeGreaterThanOrEqual(0);
  expect(metrics.right).toBeLessThanOrEqual(page.viewportSize().width);
  expect(Math.abs(metrics.bottomGap)).toBeLessThanOrEqual(1);
  expect(metrics.bottom).toBeGreaterThanOrEqual(page.viewportSize().height - 1);
  expect(metrics.linksBottom).toBeLessThanOrEqual(metrics.lineTop + 1);
  expect(metrics.contrast).toBeGreaterThanOrEqual(4.5);
  if (zoom) {
    expect(metrics.size).toBeGreaterThanOrEqual(20);
    const phrases = await line.evaluate(el => ['busnes.app LLC', 'Ky Technologies'].map(name => {
      const start = el.textContent.indexOf(name);
      const range = document.createRange();
      range.setStart(el.firstChild, start);
      range.setEnd(el.firstChild, start + name.length);
      return [...range.getClientRects()].map(rect => ({ left: rect.left, right: rect.right }));
    }));
    for (const rects of phrases) {
      expect(rects).toHaveLength(1);
      expect(rects[0].left).toBeGreaterThanOrEqual(0);
      expect(rects[0].right).toBeLessThanOrEqual(320);
    }
  }
}

for (const surface of pages) {
  for (const colorScheme of ['light', 'dark']) {
    for (const width of [1280, 390, 320]) {
      test(`${surface} ${colorScheme} ${width}${width === 320 ? ' at 200% text' : ''}`, async ({ page }, testInfo) => {
        await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${surface}.html`);
        await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute('content', /script-src 'self'/);
        if (width === 320) await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
        await verify(page, width === 320);
        if (['index', 'pricing'].includes(surface) && width !== 320) {
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await page.screenshot({ path: testInfo.outputPath(`after-${surface}-${width}-${colorScheme}.png`) });
        }
      });
    }
  }
}

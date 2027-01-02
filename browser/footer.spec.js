import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const brand = JSON.parse(await readFile(new URL('../brand/brand-build.json', import.meta.url)));
// Owner, 21 Dec 2026: the footer ends with EULA, Privacy Policy, then the suite's operator line.
const techLine = brand.strings.operatorLine.replace('Ky Technologies', 'Ky\u00a0Technologies');
const pages = ['index', 'pricing', 'compare', 'architecture', 'founders', 'eula', 'privacy', 'refund', 'KROTRI14', '404'];

async function verify(page, surface, width, zoom) {
  const footer = page.locator('.site-footer');
  const nav = footer.locator('.footer-nav');
  const line = footer.locator('.footer-tech');
  const techLink = line.getByRole('link', { name: techLine, exact: true });
  await expect(footer).toHaveCount(1);
  await expect(line).toHaveCount(1);
  await expect(techLink).toHaveCount(1);
  await expect(techLink).toHaveAttribute('href', 'https://github.com/Busnes-app');
  expect(await line.textContent()).toBe(techLine);
  expect(techLine).toBe('Krotri, built on Ky\u00a0Technologies.');
  expect(await footer.textContent()).not.toContain(brand.strings.technologyLine);
  expect(await footer.textContent()).not.toContain('©');

  const prefix = surface === '404' ? '/' : '';
  for (const [name, href] of [
    ['Refund Policy', `${prefix}refund.html`],
    ['EULA', `${prefix}eula.html`],
    ['Privacy Policy', `${prefix}privacy.html`],
  ]) {
    const link = nav.getByRole('link', { name, exact: true });
    await expect(link).toHaveAttribute('href', href);
    await page.keyboard.press('Tab');
    await link.focus();
    await expect(link).toHaveCSS('outline-style', 'solid');
  }
  await page.keyboard.press('Tab');
  await techLink.focus();
  await expect(techLink).toHaveCSS('outline-style', 'solid');

  await page.evaluate(() => document.fonts.ready);
  const metrics = await line.evaluate(el => {
    const linkEl = el.querySelector('a') ?? el;
    const range = document.createRange();
    range.selectNodeContents(linkEl.firstChild ?? linkEl);
    const footer = el.closest('.site-footer');
    const nav = footer.querySelector('.footer-nav');
    const links = [...nav.querySelectorAll('a')];
    const refund = links.find(a => a.textContent.trim() === 'Refund Policy').getBoundingClientRect();
    const eula = links.find(a => a.textContent.trim() === 'EULA').getBoundingClientRect();
    const privacy = links.find(a => a.textContent.trim() === 'Privacy Policy').getBoundingClientRect();
    const lineRect = el.getBoundingClientRect();
    const textRect = range.getBoundingClientRect();
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const luminance = color => {
      ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(v => v / 255)
        .map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
        .reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
    };
    const [ink, bg] = [luminance(getComputedStyle(linkEl).color), luminance(getComputedStyle(footer).backgroundColor)];
    return {
      lines: range.getClientRects().length,
      bottomGap: document.documentElement.scrollHeight - (footer.getBoundingClientRect().bottom + scrollY),
      bottom: footer.getBoundingClientRect().bottom + scrollY,
      navBottom: nav.getBoundingClientRect().bottom,
      lineTop: lineRect.top,
      clipped: el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
      left: textRect.left,
      right: textRect.right,
      lineRight: lineRect.right,
      refund,
      eula,
      privacy,
      textAlign: getComputedStyle(el).textAlign,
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
  expect(metrics.navBottom).toBeLessThanOrEqual(metrics.lineTop + 1);
  expect(metrics.textAlign).toBe('right');
  expect(metrics.contrast).toBeGreaterThanOrEqual(4.5);

  if (width >= 1280) {
    // EULA and Privacy Policy sit directly to the right of Refund Policy on the same row.
    expect(Math.abs(metrics.eula.top - metrics.refund.top)).toBeLessThanOrEqual(1);
    expect(metrics.eula.left).toBeGreaterThan(metrics.refund.right);
    expect(Math.abs(metrics.privacy.top - metrics.eula.top)).toBeLessThanOrEqual(1);
    expect(metrics.privacy.left).toBeGreaterThan(metrics.eula.right);
    // "Krotri, built on Ky Technologies." is right-justified under the links.
    expect(Math.abs(metrics.right - metrics.privacy.right)).toBeLessThanOrEqual(2);
  }

  if (zoom) {
    expect(metrics.size).toBeGreaterThanOrEqual(20);
    const phrases = await line.evaluate(el => ['Ky\u00a0Technologies'].map(name => {
      const textNode = (el.querySelector('a') ?? el).firstChild;
      const start = textNode.textContent.indexOf(name);
      const range = document.createRange();
      range.setStart(textNode, start);
      range.setEnd(textNode, start + name.length);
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
        await verify(page, surface, width, width === 320);
        if (['index', 'pricing'].includes(surface) && width !== 320) {
          await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
          await page.screenshot({ path: testInfo.outputPath(`after-${surface}-${width}-${colorScheme}.png`) });
        }
      });
    }
  }
}

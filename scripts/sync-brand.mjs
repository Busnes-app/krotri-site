import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';

const source = resolve(process.argv[2] ?? '../ky-ui');
const check = process.argv.includes('--check');
const root = new URL('../', import.meta.url);
const { buildBrand } = await import(pathToFileURL(join(source, 'scripts/brand.mjs')));
const raw = await readFile(join(source, 'src/brand-krotri.json'));
const build = buildBrand(JSON.parse(raw));
const brand = JSON.parse(build);
const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
// The suite's operator line (ky-ui `strings.operatorLine`), which already keeps "Ky\u00a0Technologies" together.
const operatorLine = brand.strings.operatorLine.replace('Ky Technologies', 'Ky\u00a0Technologies');
const techHref = 'https://github.com/Busnes-app';
const eulaPath = new URL(brand.legal.eula).pathname;
const privacyPath = new URL(brand.legal.privacy).pathname;
const files = new Map([['brand/brand.json', raw], ['brand/brand-build.json', build]]);
for (const name of (await readdir(root)).filter(name => name.endsWith('.html'))) {
  let html = await readFile(new URL(name, root), 'utf8');
  html = html.replace('  <link rel="stylesheet" href="/brand/legal-footer.css">\n', '');
  const at = html.indexOf('  <footer class="site-footer">');
  if (at < 0) throw new Error(`Missing footer: ${name}`);
  let tail = html.slice(at);
  tail = tail.replace(/    <!-- ky-ui legal footer -->[\s\S]*?    <!-- \/ky-ui legal footer -->\n/, '');
  const eulaHref = name === '404.html' ? eulaPath : eulaPath.slice(1);
  const privacyHref = name === '404.html' ? privacyPath : privacyPath.slice(1);
  const eulaCurrent = name === eulaPath.slice(1) ? ' aria-current="page"' : '';
  const privacyCurrent = name === privacyPath.slice(1) ? ' aria-current="page"' : '';
  const legalLinks = [
    `          <a class="footer-contact" href="${escape(eulaHref)}"${eulaCurrent}>EULA</a>`,
    `          <a class="footer-contact" href="${escape(privacyHref)}"${privacyCurrent}>Privacy Policy</a>`,
  ].join('\n');
  const navMatch = tail.match(/^[ ]*<nav class="footer-nav" aria-label="Footer">\n([\s\S]*?)^[ ]*<\/nav>/m);
  if (!navMatch) throw new Error(`Missing footer nav: ${name}`);
  const navLines = navMatch[1]
    .split('\n')
    .filter(Boolean)
    .map(line => line.trim())
    .filter(line => !/href="\/?(?:eula|privacy)\.html"/.test(line) && !line.includes(brand.legal.eula) && !line.includes(brand.legal.privacy));
  const refundIndex = navLines.findIndex(line => line.includes('>Refund Policy</a>'));
  if (refundIndex < 0) throw new Error(`Missing Refund Policy link in footer: ${name}`);
  const formattedLinks = navLines.map(line => `          ${line}`);
  formattedLinks.splice(refundIndex + 1, 0, legalLinks);
  const metaBlock = [
    '      <div class="footer-meta">',
    '        <nav class="footer-nav" aria-label="Footer">',
    ...formattedLinks,
    '        </nav>',
    `        <p class="footer-tech"><a href="${escape(techHref)}">${escape(operatorLine)}</a></p>`,
    '      </div>',
  ].join('\n');
  if (tail.includes('      <div class="footer-meta">')) {
    tail = tail.replace(/      <div class="footer-meta">[\s\S]*?      <\/div>/, metaBlock);
  } else {
    tail = tail.replace(/      <nav class="footer-nav" aria-label="Footer">[\s\S]*?      <\/nav>/, metaBlock);
  }
  html = html.slice(0, at) + tail;
  files.set(name, Buffer.from(html));
}
const manifest = {
  version: JSON.parse(await readFile(join(source, 'package.json'), 'utf8')).version,
  source: 'https://github.com/Busnes-app/ky-ui',
  commit: execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  files: Object.fromEntries([...files].filter(([name]) => name.startsWith('brand/')).map(([name, bytes]) => [name.slice(6), createHash('sha256').update(bytes).digest('hex')])),
};
files.set('brand/VERSION', Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
for (const [name, bytes] of files) {
  const path = new URL(name, root);
  if (check) {
    if (!(await readFile(path)).equals(bytes)) throw new Error(`Stale generated file: ${name}`);
  } else await writeFile(path, bytes);
}
console.log(`${check ? 'Checked' : 'Updated'} site brand/footer from ${manifest.commit}`);

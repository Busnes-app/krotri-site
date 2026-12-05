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
const shell = await readFile(join(source, 'src/shell.css'), 'utf8');
const css = shell.slice(shell.indexOf('/* ---------- Legal footer:'), shell.indexOf('/* ---------- App frame:'));
if (!css.includes('.ky-legal-line')) throw new Error('Shared legal-footer CSS was not found');
const previous = JSON.parse(await readFile(new URL('brand/brand.json', root), 'utf8'));
const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const footer = `    <!-- ky-ui legal footer -->
    <div class="ky-legal-footer">
      <div class="ky-legal-links">
        <a href="${escape(brand.legal.eula)}" target="_blank" rel="noopener noreferrer">EULA</a>
        <span aria-hidden="true">·</span>
        <a href="${escape(brand.legal.privacy)}" target="_blank" rel="noopener noreferrer">Privacy Policy</a>
      </div>
      <p class="ky-legal-line">${escape(brand.strings.operatorLine)}</p>
    </div>
    <!-- /ky-ui legal footer -->`;
const files = new Map([['brand/brand.json', raw], ['brand/brand-build.json', build], ['brand/legal-footer.css', Buffer.from(css)]]);
for (const name of (await readdir(root)).filter(name => name.endsWith('.html'))) {
  let html = await readFile(new URL(name, root), 'utf8');
  const at = html.indexOf('  <footer class="site-footer">');
  if (at < 0) throw new Error(`Missing footer: ${name}`);
  let tail = html.slice(at);
  tail = tail.replace(`      <p>${escape(previous.strings.operatorLine)}</p>\n`, '');
  tail = tail.replace(/^        <a[^\n]+href="\/?(?:privacy|eula)\.html"[^\n]+<\/a>\n/gm, '');
  if (tail.includes('<!-- ky-ui legal footer -->')) tail = tail.replace(/    <!-- ky-ui legal footer -->[\s\S]*?    <!-- \/ky-ui legal footer -->/, footer);
  else tail = tail.replace('  </footer>', `${footer}\n  </footer>`);
  html = html.slice(0, at) + tail;
  if (!html.includes('href="/brand/legal-footer.css"')) html = html.replace(/(  <link rel="stylesheet" href="\/?css\/styles\.css">)/, '$1\n  <link rel="stylesheet" href="/brand/legal-footer.css">');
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

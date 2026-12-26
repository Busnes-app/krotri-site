# Krotri

Static marketing website for [Krotri](https://krotri.com/) — email, contacts, calendar, tasks, notes, drive, chat, and passwords behind one sign-in. Krotri, built on Ky Technologies.

## Local verification

```sh
python3 -I -m unittest discover -s tests -v
npm ci
./node_modules/.bin/playwright install chromium
npm run test:browser
```

The browser suite serves the exact allowlisted `_site` artifact built by `scripts/build-site.sh`, which the Pages workflow also uses. All nine pages are checked in light/dark at 1280/390px and at 320px with 200% text: exact `textContent`, safe legal links, bottom placement, contrast, fitting and nonbreaking legal names.

## Shared legal footer

`brand/brand.json` is the unedited Krotri profile from ky-ui; `brand/brand-build.json` and the legal links and operator line ("Krotri, built on Ky Technologies.", `strings.operatorLine`) in every page's footer come from that same source. `brand/VERSION` records its commit and hashes. Refresh and verify from a trusted ky-ui checkout:

```sh
node scripts/sync-brand.mjs /path/to/ky-ui
node scripts/sync-brand.mjs /path/to/ky-ui --check
```

The generator executes ky-ui's build helper, so use a reviewed checkout. It preserves policy-body text and all non-legal footer navigation. Legal text and destinations are never independently retyped. The Pages artifact includes only the published site files, not build metadata, test tooling or dependencies.

## Deployment

Pushes to `main` run the test suite and deploy the allowlisted static files to GitHub Pages via [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml).

## Promo card page

`krotri14.html` is the page behind the printed cards, at `krotri.com/KROTRI14` and `krotri.com/krotri14`. It is linked from no other page, carries `noindex` and is not in the sitemap. Its button hands the code to the trial signup, where billing decides whether it still works.

## Contact

- Support: `support@krotri.com`
- Abuse: `abuse@krotri.com`
- Privacy: `privacy@krotri.com`
- Security policy: https://busnes.app/security.html

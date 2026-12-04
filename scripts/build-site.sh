#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf _site
mkdir -p _site/css _site/js _site/brand _site/assets/apps _site/assets/icons _site/.well-known
cp index.html pricing.html compare.html founders.html privacy.html refund.html eula.html 404.html _site/
cp CNAME .nojekyll robots.txt sitemap.xml favicon.ico _site/
cp .well-known/security.txt _site/.well-known/
cp css/styles.css _site/css/
cp brand/legal-footer.css _site/brand/
cp js/site.js js/theme.js _site/js/
cp assets/fira-sans-*.woff2 assets/fira-sans-OFL.txt \
   assets/mark.svg assets/mark-light.svg assets/mark-dark.svg \
   assets/mark-32.png assets/apple-touch-icon.png \
   assets/krotri-keystone.webp assets/og-card.png _site/assets/
cp assets/apps/*.webp _site/assets/apps/
cp assets/icons/*.svg _site/assets/icons/

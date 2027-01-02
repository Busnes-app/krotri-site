import hashlib
import json
import re
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import unittest


ROOT = Path(__file__).resolve().parents[1]
UNLISTED = {"404.html", "krotri14.html"}  # kept out of search engines and the sitemap


class SiteParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.elements = []

    def handle_starttag(self, tag, attrs):
        self.elements.append((tag, dict(attrs)))


class SiteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.pages = {}
        for path in sorted(ROOT.glob("*.html")):
            parser = SiteParser()
            parser.feed(path.read_text(encoding="utf-8"))
            parser.close()
            cls.pages[path.name] = parser.elements
        cls.elements = cls.pages["index.html"]
        cls.links = [attrs["href"] for tag, attrs in cls.elements if tag == "a"]

    def test_internal_links_match_unique_targets(self):
        page_ids = {}
        for page, elements in self.pages.items():
            ids = [attrs["id"] for _, attrs in elements if "id" in attrs]
            self.assertEqual(len(ids), len(set(ids)), page)
            page_ids[page] = set(ids)
        for page, elements in self.pages.items():
            for link in [attrs["href"] for tag, attrs in elements if tag == "a"]:
                target = urlsplit(link)
                if target.scheme or target.netloc:
                    continue
                with self.subTest(page=page, link=link):
                    if page == "404.html" and target.path:
                        self.assertTrue(target.path.startswith("/"), "404.html links must be root-relative")
                    rel_path = target.path.lstrip("/")
                    if target.path == "/":
                        rel_path = "index.html"
                    if rel_path:
                        self.assertTrue((ROOT / rel_path).is_file())
                    if target.fragment:
                        self.assertIn(target.fragment, page_ids[rel_path or page])
        self.assertGreaterEqual(self.links.count("#signup"), 2)
        self.assertIn("pricing.html", self.links)

    def test_page_assets_exist(self):
        assets = []
        for page, elements in self.pages.items():
            for tag, attrs in elements:
                if tag in ("img", "script") and "src" in attrs:
                    assets.append((page, attrs["src"]))
                elif tag == "source" and "srcset" in attrs:
                    assets.append((page, attrs["srcset"]))
                elif tag == "link" and attrs.get("rel") != "canonical" and "href" in attrs:
                    assets.append((page, attrs["href"]))
        for page, asset in assets:
            with self.subTest(page=page, asset=asset):
                if page == "404.html":
                    self.assertTrue(asset.startswith("/"), "404.html assets must be root-relative")
                rel_asset = asset.lstrip("/")
                self.assertGreater((ROOT / rel_asset).stat().st_size, 0)

    def test_canonical_urls_use_krotri_com(self):
        for page, elements in self.pages.items():
            with self.subTest(page=page):
                urls = [attrs["href"] for tag, attrs in elements if tag == "link" and attrs.get("rel") == "canonical"]
                if page in UNLISTED:
                    self.assertEqual(urls, [])
                    robots = [
                        attrs["content"]
                        for tag, attrs in elements
                        if tag == "meta" and attrs.get("name") == "robots"
                    ]
                    self.assertTrue(any("noindex" in value for value in robots))
                    continue
                path = "" if page == "index.html" else page
                self.assertEqual(urls, [f"https://krotri.com/{path}"])

    def test_hosting_choices_have_labels_and_a_default(self):
        choices = [
            attrs for tag, attrs in self.elements
            if tag == "input" and attrs.get("type") == "radio" and attrs.get("name") == "hosting"
        ]
        self.assertEqual({attrs["id"] for attrs in choices}, {"hosting-zentri", "hosting-self"})
        self.assertEqual([attrs["id"] for attrs in choices if "checked" in attrs], ["hosting-zentri"])
        labels = {attrs.get("for") for tag, attrs in self.elements if tag == "label"}
        self.assertTrue(all(attrs["id"] in labels for attrs in choices))

    def test_legal_pages_are_linked_and_indexable(self):
        for page in ("privacy.html", "refund.html", "eula.html"):
            with self.subTest(page=page):
                self.assertIn(page, [urlsplit(link).path.lstrip('/') for link in self.links])
                robots = [
                    attrs["content"]
                    for tag, attrs in self.pages[page]
                    if tag == "meta" and attrs.get("name") == "robots"
                ]
                self.assertFalse(any("noindex" in value.split(", ") for value in robots))

    def test_billing_choices_default_to_annual(self):
        for page in ("pricing.html", "founders.html"):
            with self.subTest(page=page):
                elements = self.pages[page]
                choices = [
                    attrs for tag, attrs in elements
                    if tag == "input" and attrs.get("type") == "radio" and attrs.get("name") == "billing"
                ]
                self.assertEqual({attrs["id"] for attrs in choices}, {"billing-annual", "billing-monthly"})
                self.assertEqual([attrs["id"] for attrs in choices if "checked" in attrs], ["billing-annual"])
                labels = {attrs.get("for") for tag, attrs in elements if tag == "label"}
                self.assertTrue(all(attrs["id"] in labels for attrs in choices))

    def test_founders_page_linked_and_hooks_wired(self):
        for page in ("index.html", "pricing.html", "compare.html"):
            hrefs = [attrs["href"] for tag, attrs in self.pages[page] if tag == "a"]
            with self.subTest(page=page):
                self.assertIn("founders.html", hrefs)

        founders = self.pages["founders.html"]
        self.assertIn(("body", {"class": "has-rail", "data-page": "founders"}), founders)
        tracked = [attrs for _, attrs in founders if "data-track" in attrs]
        self.assertTrue(any(attrs["data-track"] == "click_live_demo" for attrs in tracked))
        checkout_plans = {
            attrs.get("data-plan")
            for attrs in tracked
            if attrs["data-track"] == "begin_checkout" and attrs.get("data-billing") == "annual"
        }
        self.assertEqual(checkout_plans, {"personal", "couple", "family"})
        monthly_checkout_plans = {
            attrs.get("data-plan")
            for attrs in tracked
            if attrs["data-track"] == "begin_checkout" and attrs.get("data-billing") == "monthly"
        }
        self.assertEqual(monthly_checkout_plans, {"personal", "couple", "family"})
        all_checkout_plans = {
            attrs.get("data-plan")
            for attrs in tracked
            if attrs["data-track"] == "begin_checkout"
        }
        self.assertNotIn("business", all_checkout_plans)

        # Preserve privacy.html contract: no third-party scripts loaded anywhere on the site.
        for page, elements in self.pages.items():
            for tag, attrs in elements:
                if tag == "script" and "src" in attrs:
                    src = urlsplit(attrs["src"])
                    with self.subTest(page=page, src=attrs["src"]):
                        self.assertFalse(src.scheme or src.netloc)

    def test_business_plan_is_annual_only(self):
        for page in ("pricing.html", "compare.html"):
            text = (ROOT / page).read_text(encoding="utf-8")
            with self.subTest(page=page):
                self.assertIn("annual only", text.lower())
                self.assertNotIn("$9.99 per user/mo", text)
                self.assertNotIn("$9.99/mo per user", text)
        pricing_text = (ROOT / "pricing.html").read_text(encoding="utf-8")
        monthly_table = pricing_text.split('class="limits-table plan-table plan-table-monthly"', 1)[1].split("</table>", 1)[0]
        for plan in ("Personal", "Couple", "Family"):
            self.assertIn(plan, monthly_table)
        for excluded in ("Business", "Enterprise"):
            self.assertNotIn(excluded, monthly_table)
        founders_text = (ROOT / "founders.html").read_text(encoding="utf-8")
        self.assertNotIn("Request Business", founders_text)
        self.assertNotIn('data-plan="business"', founders_text)

    def test_enterprise_is_custom_work_outside_krotri(self):
        pricing = (ROOT / "pricing.html").read_text(encoding="utf-8")
        box = pricing.split('id="enterprise"', 1)[1].split("</aside>", 1)[0]
        self.assertIn("busnes.app llc", box)
        self.assertIn("isn’t a Krotri plan", box)
        for table in pricing.split("<table")[1:]:
            self.assertNotIn("Enterprise", table.split("</table>", 1)[0])
        for page in ("index.html", "eula.html", "privacy.html", "refund.html", "founders.html"):
            with self.subTest(page=page):
                self.assertNotIn("Enterprise", (ROOT / page).read_text(encoding="utf-8"))

    def test_support_email_linked_and_no_ky_contact(self):
        for page, elements in self.pages.items():
            hrefs = [attrs["href"] for tag, attrs in elements if tag == "a"]
            with self.subTest(page=page, check="support"):
                self.assertIn("mailto:support@krotri.com", hrefs)
            with self.subTest(page=page, check="abuse"):
                self.assertIn("mailto:abuse@krotri.com", hrefs)
            for href in hrefs:
                with self.subTest(page=page, href=href):
                    link = urlsplit(href)
                    self.assertNotEqual((link.scheme, link.path), ("mailto", "hello@busnes.app"))
                    self.assertNotEqual(link.netloc, "id.krotri.com")

    def test_live_seo_security_and_github_pages_files(self):
        self.assertEqual((ROOT / "CNAME").read_text(encoding="utf-8").strip(), "krotri.com")
        self.assertTrue((ROOT / ".nojekyll").is_file())
        self.assertGreater((ROOT / "favicon.ico").stat().st_size, 0)
        self.assertGreater((ROOT / "assets/og-card.png").stat().st_size, 0)

        robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
        self.assertIn("Sitemap: https://krotri.com/sitemap.xml", robots)

        sitemap = (ROOT / "sitemap.xml").read_text(encoding="utf-8")
        for page in self.pages:
            if page in UNLISTED:
                self.assertNotIn(page.removesuffix(".html"), sitemap.lower())
                continue
            expected_url = "https://krotri.com/" if page == "index.html" else f"https://krotri.com/{page}"
            with self.subTest(sitemap_url=expected_url):
                self.assertIn(f"<loc>{expected_url}</loc>", sitemap)

        security_txt = (ROOT / ".well-known/security.txt").read_text(encoding="utf-8")
        self.assertIn("mailto:abuse@krotri.com", security_txt)
        self.assertIn("https://krotri.com/.well-known/security.txt", security_txt)

        for page, elements in self.pages.items():
            with self.subTest(page=page):
                descriptions = [
                    attrs.get("content", "")
                    for tag, attrs in elements
                    if tag == "meta" and attrs.get("name") == "description"
                ]
                self.assertTrue(descriptions and descriptions[0].strip())
                csp = [
                    attrs.get("content", "")
                    for tag, attrs in elements
                    if tag == "meta" and attrs.get("http-equiv") == "Content-Security-Policy"
                ]
                self.assertTrue(csp)
                classes = {attrs.get("class", "") for _, attrs in elements}
                self.assertNotIn("legal-draft", classes)
                if page != "404.html":
                    og_images = [
                        attrs.get("content", "")
                        for tag, attrs in elements
                        if tag == "meta" and attrs.get("property") == "og:image"
                    ]
                    self.assertEqual(og_images, ["https://krotri.com/assets/og-card.png"])

    def test_theme_switch_present_in_sidebar_and_script_loaded(self):
        for page, elements in self.pages.items():
            scripts = [attrs.get("src", "").lstrip("/") for tag, attrs in elements if tag == "script"]
            with self.subTest(page=page, check="theme_script"):
                self.assertIn("js/theme.js", scripts)
        for page in ("index.html", "pricing.html", "compare.html", "architecture.html", "founders.html"):
            buttons = [
                attrs
                for tag, attrs in self.pages[page]
                if tag == "button" and "rail-theme" in attrs.get("class", "").split()
            ]
            with self.subTest(page=page, check="rail_theme_button"):
                self.assertEqual(len(buttons), 1)
                self.assertEqual(buttons[0].get("type"), "button")
                self.assertNotIn("aria-pressed", buttons[0])

    def test_pages_workflow_and_repo_stay_clean(self):
        workflow = (ROOT / ".github/workflows/deploy-pages.yml").read_text(encoding="utf-8")
        self.assertIn("upload-pages-artifact", workflow)
        self.assertIn("path: _site", workflow)
        for forbidden in ("demo", "LAUNCH.md", "PRODUCT.md", "DESIGN.md", "AGENTS.md", ".impeccable", "marketing"):
            with self.subTest(forbidden=forbidden):
                self.assertNotIn(forbidden, workflow)
                self.assertFalse((ROOT / forbidden).exists())
        self.assertEqual(list(ROOT.glob("assets/**/*.json")), [])


    def test_promo_card_page(self):
        # Printed cards: "14 months for the price of 12", code KROTRI14, "Redeem at krotri.com" (owner, 26 Dec 2026).
        trial = "https://billing.krotri.app/trial"
        hrefs = {page: [attrs["href"] for tag, attrs in elements if tag == "a"] for page, elements in self.pages.items()}
        self.assertIn(f"{trial}?promo=KROTRI14", hrefs["krotri14.html"])
        for page in ("index.html", "pricing.html"):
            with self.subTest(page=page):
                self.assertIn(f"{trial}#promo", hrefs[page])
        for page in set(self.pages) - {"krotri14.html"}:
            with self.subTest(page=page):
                self.assertNotIn("krotri14", (ROOT / page).read_text(encoding="utf-8").lower())
        build = (ROOT / "scripts/build-site.sh").read_text(encoding="utf-8")
        for name in ("KROTRI14", "krotri14"):
            self.assertIn(f"_site/{name}.html", build)


class BrandTest(unittest.TestCase):
    """Names come from ky-ui's brand.json, vendored unedited in brand/ (see brand/VERSION)."""

    OLD_SUITE = re.compile(r"(?<![\w@.-])Zentri(?![\w@-])")  # as ky-ui check-brand.mjs: Zentri.me too
    URL = re.compile(r"\b(?:[a-z][\w+.-]*://|mailto:)[^\s\"'`<>]+", re.I)

    @classmethod
    def setUpClass(cls):
        cls.raw = (ROOT / "brand/brand.json").read_bytes()
        cls.brand = json.loads(cls.raw)

    def test_vendored_brand_matches_version(self):
        version = json.loads((ROOT / "brand/VERSION").read_text(encoding="utf-8"))
        for name, digest in version["files"].items():
            with self.subTest(file=name):
                self.assertEqual(hashlib.sha256((ROOT / 'brand' / name).read_bytes()).hexdigest(), digest)
        self.assertEqual(self.brand["suite"], "Krotri")
        build = json.loads((ROOT / 'brand/brand-build.json').read_text(encoding='utf-8'))
        self.assertEqual(build['strings'], self.brand['strings'])
        self.assertEqual(build['legal'], self.brand['legal'])
        self.assertEqual(build['strings']['operatorLine'], 'Krotri, built on Ky\u00a0Technologies.')

    def test_ci_checks_the_recorded_ky_ui_commit(self):
        # CI's pinned ky-ui ref must be the commit brand/VERSION was generated from.
        version = json.loads((ROOT / "brand/VERSION").read_text(encoding="utf-8"))
        refs = re.findall(r"repository: Busnes-app/ky-ui\s+ref: ([0-9a-f]{40})",
                          (ROOT / ".github/workflows/ci.yml").read_text(encoding="utf-8"))
        self.assertEqual(refs, [version["commit"]])

    def test_old_suite_name_check(self):
        for line, old in {"Zentri home": True, "Back to Zentri.": True, "Zentri’s servers": True,
                          "Zentri.me home": True, "Krotri home": False, "@zentrimail.com": False,
                          "zentri:track": False, "hosting-zentri": False}.items():
            self.assertEqual(bool(self.OLD_SUITE.search(line)), old, line)

    def test_no_old_suite_name(self):
        for path in [*sorted(ROOT.glob("*.html")), *sorted(ROOT.glob("js/*.js"))]:
            for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
                with self.subTest(file=path.name, line=number):
                    self.assertIsNone(self.OLD_SUITE.search(self.URL.sub(" ", line)), line.strip())

    def test_titles_and_app_labels_use_brand_names(self):
        for path in sorted(ROOT.glob("*.html")):
            title = re.search(r"<title>(.*?)</title>", path.read_text(encoding="utf-8")).group(1)
            with self.subTest(page=path.name):
                self.assertIn(self.brand["suite"], title)
        index = (ROOT / "index.html").read_text(encoding="utf-8")
        for product in ("kymessage", "kyvault"):
            with self.subTest(product=product):
                label = f"<strong>{self.brand['products'][product]['short']}</strong>"
                self.assertTrue(label in index, f"index.html lacks {label}")

    def test_footer_links_and_operator_line(self):
        # Owner, 21 Dec 2026: every Krotri surface ends with EULA, Privacy Policy, then the operator line.
        line = self.brand["strings"]["operatorLine"].replace("Ky Technologies", "Ky\u00a0Technologies")
        self.assertIn("Ky\u00a0Technologies", line)
        eula_path = urlsplit(self.brand["legal"]["eula"]).path
        privacy_path = urlsplit(self.brand["legal"]["privacy"]).path
        for page in sorted(ROOT.glob("*.html")):
            text = page.read_text(encoding="utf-8")
            footer = text[text.index('<footer class="site-footer">'):]
            with self.subTest(page=page.name):
                self.assertEqual(footer.count(f'<p class="footer-tech"><a href="https://github.com/Busnes-app">{line}</a></p>'), 1)
                self.assertNotIn(self.brand["strings"]["technologyLine"], footer)
                self.assertNotIn("Ky Technologies", footer)
                self.assertNotIn("©", footer)
                self.assertNotIn("&copy;", footer)
                self.assertLess(footer.index("</nav>"), footer.index('<p class="footer-tech">'))
                nav = footer.split('<nav class="footer-nav" aria-label="Footer">', 1)[1].split("</nav>", 1)[0]
                parser = SiteParser()
                parser.feed(nav)
                hrefs = [attrs["href"] for tag, attrs in parser.elements if tag == "a"]
                prefix = "/" if page.name == "404.html" else ""
                expected_tail = [
                    f"{prefix}refund.html",
                    eula_path if prefix else eula_path.lstrip("/"),
                    privacy_path if prefix else privacy_path.lstrip("/"),
                ]
                self.assertEqual(hrefs[-3:], expected_tail)
                if page.name in ("eula.html", "privacy.html", "refund.html"):
                    current = [attrs["href"] for tag, attrs in parser.elements if tag == "a" and attrs.get("aria-current") == "page"]
                    self.assertEqual(current, [page.name])

    def test_every_footer_links_the_status_page(self):
        link = '<a class="footer-contact" href="https://status.krotri.com/">Status</a>'
        for path in sorted(ROOT.glob("*.html")):
            text = path.read_text(encoding="utf-8")
            footer = text[text.index('<footer class="site-footer">'):]
            with self.subTest(page=path.name):
                self.assertIn(link, footer)

    def test_legal_pages_name_the_entity_without_a_trade_name(self):
        # FOLLOW-UP (Krotri d/b/a): once registered, name "busnes.app llc, doing business as Krotri".
        for page in ("privacy.html", "eula.html", "refund.html"):
            text = (ROOT / page).read_text(encoding="utf-8")
            with self.subTest(page=page):
                self.assertIn("busnes.app llc", text)
                self.assertNotIn("busnes.app LLC", text)
                self.assertNotRegex(text, r"(?i)doing business as|trade name|d/b/a")

    def test_no_old_domain_line_or_marks(self):
        published = [*sorted(ROOT.glob("*.html")), *sorted(ROOT.glob("js/*.js")), ROOT / "README.md", ROOT / "CNAME",
                     ROOT / "robots.txt", ROOT / "sitemap.xml", ROOT / ".well-known/security.txt"]
        for path in published:
            text = path.read_text(encoding="utf-8")
            with self.subTest(file=path.name):
                self.assertNotIn("zentri.me", text.lower())  # the domain lapses (owner, 2 Dec 2026)
                self.assertNotIn("zentrimail.com", text)
                self.assertNotRegex(text, r"(?i)operated by busnes\.app LLC and built on")
                self.assertNotRegex(text, "[™®]")


class DriveLinkWarningTests(unittest.TestCase):
    """Wherever a page says to paste a Drive link into mail, it says who can open the file."""

    def test_pasted_links_carry_the_warning(self):
        for name in ("index.html", "pricing.html", "compare.html", "eula.html"):
            with self.subTest(page=name):
                self.assertRegex((ROOT / name).read_text(encoding="utf-8"), r"(?s)link in Drive and paste it.{0,220}Anyone who can read the message can open the file, because the link contains its key\.")


class EncryptionClaimTests(unittest.TestCase):
    """Every page describes the same hosted build."""

    def test_pages_agree_on_what_is_encrypted(self):
        retired = (
            "enforced for every account", "always end-to-end encrypted", "enforced OpenPGP",
            "outside a vault", "non-vault files", "E2EE Vaults", "Not end-to-end: the server decrypts",
            "Each device gets its own app password", "separate master password",
            "Messages, files, and calls are end-to-end encrypted",
            "Encrypt turned on", "urn on Encrypt", "without Encrypt",
        )
        for name in ("index.html", "pricing.html", "founders.html", "compare.html", "architecture.html", "privacy.html"):
            text = (ROOT / name).read_text(encoding="utf-8")
            for claim in retired:
                with self.subTest(page=name, claim=claim):
                    self.assertNotIn(claim, text)
            with self.subTest(page=name, claim="mail"):
                self.assertRegex(text, r"(?i)mail between Krotri users|end-to-end between Krotri users|you send to other Krotri users, automatically")
            with self.subTest(page=name, claim="one-time link"):
                self.assertIn("one-time link", text)
                self.assertRegex(text, r"anyone who can read that email can open the message")

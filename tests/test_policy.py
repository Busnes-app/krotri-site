import re
import tempfile
import unittest
from unittest.mock import patch
from html import unescape
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def text(markup):
    return " ".join(unescape(re.sub(r"<[^>]+>", "", markup)).split())


def section(page, anchor):
    markup = (ROOT / page).read_text(encoding="utf-8")
    return text(markup.split(f'<h2 id="{anchor}">', 1)[1].split("<h2", 1)[0])


class PolicyTest(unittest.TestCase):
    def test_mail_contact_privacy(self):
        policy = (ROOT / "privacy.html").read_text(encoding="utf-8")
        mail = text(policy.split('<h3 id="app-mail">', 1)[1].split("<h3", 1)[0])
        for phrase in ("account keyring", "full OpenPGP certificates", "HMAC-SHA-256",
                       "within your account", "public primary key", "across accounts",
                       "CardDAV", "CSV or vCard"):
            self.assertIn(phrase, mail)
        self.assertNotIn("Existing contacts.", mail)
        self.assertNotIn("Older contacts", policy)
        self.assertNotIn("contacts awaiting migration", policy)
        self.assertNotIn("Contacts, mail filters", policy)
        self.assertNotIn("Contacts and contact groups", mail)
        contacts = policy.split('id="mail-contacts"', 1)[1].split("</ul>", 1)[0]
        self.assertRegex(contacts, r"</h4>\s*<ul>")
        self.assertEqual(contacts.count("<li><strong>"), 3)

    def test_sending_infrastructure_and_feedback(self):
        sending = section("eula.html", "acceptable-use")
        for clause in (
            "Mail to recipients outside Krotri is sent from Krotri’s own mail servers, authenticated with SPF, DKIM, and DMARC.",
            "System email goes through Twilio Email; recovery texts and calls go through Twilio Verify.",
            "handles hard bounces and spam complaints",
            "automatically suppresses bounced or complaining addresses",
            "may immediately throttle, suspend, or ban accounts",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, sending)
        self.assertNotRegex(sending, r"AWS|Amazon|SES|SNS|Frankfurt|eu-central-1|EU email provider")

    def test_outbound_scanning_scope_and_encrypted_exception(self):
        sending = section("eula.html", "acceptable-use")
        for clause in (
            "Krotri scans outbound mail to recipients outside Krotri for spam and malware.",
            "End-to-end encrypted messages to fewer than five recipients, with no unencrypted recipients, skip the content scan because Krotri cannot read them; other encrypted messages get automated checks of what Krotri can see.",
            "Krotri handles hard bounces and spam complaints, automatically suppresses bounced or complaining addresses from further automated delivery, and may immediately throttle, suspend, or ban accounts that exceed bounce or complaint thresholds or generate verified abuse reports.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, sending)
        self.assertNotIn("Krotri runs automated outbound spam and malware scanning", sending)

    def test_malware_is_spam(self):
        sending = section("eula.html", "acceptable-use")
        self.assertIn("Sending malware, whether as an attachment or a shared file link, counts as spam and is subject to the same ban rules.", sending)

    def test_file_delivery_and_new_account_warmup(self):
        sending = section("eula.html", "acceptable-use")
        for clause in (
            "Mail to recipients outside Krotri carries no attachments; to share a file, create a link in Drive and paste it into your message.",
            "The stored file is end-to-end encrypted, but a link pasted into ordinary email isn’t. Anyone who can read the message can open the file, because the link contains its key.",
            "New accounts cannot add files to any mail, whether as attachments or shared file links, until 7 days after their first payment.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, sending)

    def test_reported_shared_file_staff_review(self):
        sending = section("eula.html", "acceptable-use")
        for clause in (
            "Anyone who receives a shared file link can report it by email to abuse@krotri.com.",
            "Include the full link from the original message, because our staff can’t open the file without it.",
            "Confirmed malware or abuse is subject to the ban rules.",
            "without staff reading customer mailboxes",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, sending)
        content = section("eula.html", "content")
        self.assertIn("Our staff do not access your content without a court order, except to review a shared file submitted through the reporting process in section 5.", content)
        self.assertNotIn("Our staff do not access your content without a court order.", content)

    def test_trial_and_first_payment_sending(self):
        sending = section("eula.html", "acceptable-use")
        self.assertIn("no free tier; trials cannot send outside Krotri", sending)
        self.assertIn("You may not send mail to recipients outside Krotri until your account’s first subscription payment completes.", sending)
        self.assertIn("Krotri-to-Krotri mail works during a trial.", sending)
        self.assertNotIn("every account is paid via Paddle", sending)
        self.assertNotIn("correspondence from paid Krotri mailboxes", sending)

    def test_sending_limits_without_operational_rates(self):
        sending = section("eula.html", "acceptable-use")
        for clause in (
            "Per-account outbound limits apply, with outside mail limited more strictly than Krotri-to-Krotri mail.",
            "New accounts have stricter limits for the first 7 days after the first payment.",
            "A message may have at most 100 recipients.",
            "Mail over the limits may be queued, delayed, or refused.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, sending)
        self.assertEqual(re.findall(r"\b\d+\b", sending), ["5", "7", "7", "100"])

    def test_spam_bans_and_one_compromise_review(self):
        bans = section("eula.html", "suspension")
        self.assertIn("We may ban accounts for spam without notice.", bans)
        self.assertIn("Any prepaid fees or remaining usage credit for that account are forfeited and will not be refunded, except where applicable law requires a refund.", bans)
        self.assertIn("No appeals for spam, except one review within 14 days of the ban if you believe your account was compromised.", bans)
        self.assertIn("Send that review request to legal@krotri.com.", bans)
        self.assertNotIn("request review of a ban or restriction", bans)

    def test_business_sending_restrictions(self):
        bans = section("eula.html", "suspension")
        self.assertIn("Violations on Business accounts may, at our sole discretion, be blocked from sending email, while other functions continue.", bans)
        self.assertIn("Business accounts with repeated spam violations may be permanently prevented from sending email and may not be renewed.", bans)

    def test_non_spam_notice_and_remedy(self):
        bans = section("eula.html", "suspension")
        for clause in (
            "Where reasonably feasible and lawful, we will give notice of such a restriction and an opportunity to remedy the issue.",
            "Urgent action may be taken without advance notice.",
            "Contact legal@krotri.com to request review of other bans or restrictions; spam bans and conduct closures are subject only to the compromised-account review described in this section.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, bans)

    def test_legal_pages_go_directly_to_the_full_policy(self):
        for page in ("refund.html", "privacy.html", "eula.html"):
            with self.subTest(page=page):
                markup = (ROOT / page).read_text(encoding="utf-8")
                self.assertNotIn('class="policy-summary"', markup)
                self.assertNotIn('id="summary"', markup)
                self.assertIn('<section class="policy-body">', markup)

    def test_refund_matches_spam_policy(self):
        refund = section("refund.html", "abuse")
        for clause in (
            "Banned accounts forfeit prepaid fees and credit, with no refund except where applicable law requires one.",
            "No appeals for spam, except one review within 14 days of the ban if you believe your account was compromised; send the request to legal@krotri.com.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, refund)

    def test_conduct_closure_and_review_boundary(self):
        bans = section("eula.html", "suspension")
        for clause in (
            "We may close any account, at our sole discretion and without prior notice, when we conclude that its owner's conduct, on or off Krotri, is harassing, demeaning, or unlawful under applicable local or international law.",
            "Such closures are final: they are not subject to review, and fees already paid are not refunded, except where the law requires otherwise.",
            "If you believe your account was compromised, you may request one review within 14 days of the closure by writing to legal@krotri.com.",
            "Contact legal@krotri.com to request review of other bans or restrictions; spam bans and conduct closures are subject only to the compromised-account review described in this section.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, bans)
        self.assertNotIn("request review of a non-spam ban or restriction", bans)

    def test_refund_matches_conduct_policy(self):
        clause = "We may close accounts without notice for harassing, demeaning, or unlawful conduct on or off Krotri; closures are final and fees are not refunded except where the law requires otherwise, with one compromised-account review available within 14 days of closure at legal@krotri.com."
        self.assertIn(clause, section("refund.html", "abuse"))

    def test_copyright_agent_and_navigation(self):
        markup = (ROOT / "eula.html").read_text(encoding="utf-8")
        self.assertIn('<a href="#copyright">13. Copyright and takedown notices</a>', markup)
        self.assertIn('<a href="mailto:copyright@krotri.com">copyright@krotri.com</a>', markup)
        copyright = section("eula.html", "copyright")
        self.assertIn("Send copyright notices and counter-notices to copyright@krotri.com or to busnes.app llc, 107 E Lancaster Ave Ste 910, Downingtown PA 19335, USA.", copyright)
        self.assertIn("Our designated agent is registered with the US Copyright Office under registration number DMCA-1088501.", copyright)

    def test_dmca_notice_elements_and_takedown(self):
        copyright = section("eula.html", "copyright")
        for clause in (
            "To submit a notice under 17 U.S.C. §512(c)(3), send our designated agent a written notice containing all of the following:",
            "Your physical or electronic signature as the copyright owner or a person authorized to act on the owner's behalf.",
            "Identification of the copyrighted work claimed to be infringed, or a representative list if multiple works at a single online site are covered.",
            "Identification of the material claimed to infringe that you want removed or disabled, and information reasonably sufficient for us to locate it, including the specific share link.",
            "Information reasonably sufficient for us to contact you, including your address, telephone number, and email address, if available.",
            "A statement that you have a good-faith belief that the use is not authorized by the copyright owner, its agent, or the law.",
            "A statement that the notice is accurate and, under penalty of perjury, that you are authorized to act on behalf of the owner of the exclusive right allegedly infringed.",
            "On receipt of a valid notice, we promptly disable access to the identified link or material and take reasonable steps to notify the affected user.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, copyright)

    def test_dmca_counter_notice_elements_and_process(self):
        copyright = section("eula.html", "copyright")
        for clause in (
            "you may send our designated agent a written counter-notice under 17 U.S.C. §512(g)",
            "Your physical or electronic signature.",
            "Identification of the removed or disabled material and the location where it appeared before removal or disabling.",
            "A statement under penalty of perjury that you have a good-faith belief that removal or disabling resulted from a mistake or misidentification of the material.",
            "Your name, address, and telephone number; a statement consenting to the jurisdiction of the Federal District Court for the judicial district where your address is located, or, if your address is outside the United States, any judicial district in which we may be found; and a statement that you will accept service of process from the person who submitted the original notice or that person's agent.",
            "When we receive a valid counter-notice, we promptly forward a copy to the original complainant and inform them that we will restore the material or access in 10 business days.",
            "We restore the material or access no earlier than 10 and no later than 14 business days after receiving the counter-notice, unless our designated agent first receives notice that the complainant has filed a court action seeking to restrain the user's infringing activity relating to that material on our service.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, copyright)

    def test_repeat_infringer_strikes(self):
        copyright = section("eula.html", "copyright")
        for clause in (
            "We count valid strikes within a rolling 12-month period.",
            "A valid strike is a copyright notice that meets the requirements above and results in removal or disabled access.",
            "First strike: the material is removed or access is disabled, and the user is warned.",
            "Second strike: public sharing is turned off for 30 days.",
            "Third strike: the account is closed.",
            "A successful counter-notice removes the strike.",
            "A counter-notice is successful when the material or access is restored under this process.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, copyright)

    def test_encrypted_links_and_eu_notice(self):
        copyright = section("eula.html", "copyright")
        for clause in (
            "We cannot see end-to-end encrypted files, so notices must identify the specific share link.",
            "Drive public links expire after 7 days by default and after no more than 30 days; download limits apply.",
            "EU users may also report allegedly illegal content to the same email or postal address above.",
            "Include the specific link, an explanation of why the content is illegal, and your contact details so we can assess the notice and respond.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, copyright)

    def test_policy_mutations_are_rejected(self):
        mutations = (
            ("eula.html", "you may request one review within 14 days of the closure", "you may request unlimited reviews", "test_conduct_closure_and_review_boundary"),
            ("eula.html", "except where the law requires otherwise.", "without exception.", "test_conduct_closure_and_review_boundary"),
            ("eula.html", "spam bans and conduct closures are subject only", "spam bans are subject only", "test_conduct_closure_and_review_boundary"),
            ("refund.html", "within 14 days of the ban", "within 30 days of the ban", "test_refund_matches_spam_policy"),
            ("refund.html", "except where the law requires otherwise, with one", "without exception, with one", "test_refund_matches_conduct_policy"),
            ("refund.html", "within 14 days of closure", "within 30 days of closure", "test_refund_matches_conduct_policy"),
            ("eula.html", "DMCA-1088501", "DMCA-0000000", "test_copyright_agent_and_navigation"),
            ("eula.html", "mailto:copyright@krotri.com", "mailto:legal@krotri.com", "test_copyright_agent_and_navigation"),
            ("eula.html", "physical or electronic signature as the copyright owner", "name as the copyright owner", "test_dmca_notice_elements_and_takedown"),
            ("eula.html", "or a representative list if multiple works at a single online site are covered", "", "test_dmca_notice_elements_and_takedown"),
            ("eula.html", "and information reasonably sufficient for us to locate it, including the specific share link", "", "test_dmca_notice_elements_and_takedown"),
            ("eula.html", "telephone number, and email address, if available", "email address", "test_dmca_notice_elements_and_takedown"),
            ("eula.html", "its agent, or the law", "or its agent", "test_dmca_notice_elements_and_takedown"),
            ("eula.html", "the notice is accurate and, under penalty of perjury", "the notice is accurate", "test_dmca_notice_elements_and_takedown"),
            ("eula.html", "we promptly disable access", "we may eventually disable access", "test_dmca_notice_elements_and_takedown"),
            ("eula.html", "Your physical or electronic signature.</li>", "Your name.</li>", "test_dmca_counter_notice_elements_and_process"),
            ("eula.html", "the location where it appeared before removal or disabling", "its current location", "test_dmca_counter_notice_elements_and_process"),
            ("eula.html", "A statement under penalty of perjury that you have a good-faith belief", "A statement that you think", "test_dmca_counter_notice_elements_and_process"),
            ("eula.html", "or, if your address is outside the United States, any judicial district in which we may be found;", "", "test_dmca_counter_notice_elements_and_process"),
            ("eula.html", "you will accept service of process", "you may refuse service of process", "test_dmca_counter_notice_elements_and_process"),
            ("eula.html", "we promptly forward a copy to the original complainant", "we retain the counter-notice privately", "test_dmca_counter_notice_elements_and_process"),
            ("eula.html", "no earlier than 10 and no later than 14 business days", "within 30 days", "test_dmca_counter_notice_elements_and_process"),
            ("eula.html", "has filed a court action", "has objected by email", "test_dmca_counter_notice_elements_and_process"),
            ("eula.html", "rolling 12-month period", "rolling 24-month period", "test_repeat_infringer_strikes"),
            ("eula.html", "First strike: the material is removed or access is disabled, and the user is warned.", "First strike: no action is taken.", "test_repeat_infringer_strikes"),
            ("eula.html", "Second strike: public sharing is turned off for 30 days.", "Second strike: public sharing is turned off for 7 days.", "test_repeat_infringer_strikes"),
            ("eula.html", "Third strike: the account is closed.", "Fourth strike: the account is closed.", "test_repeat_infringer_strikes"),
            ("eula.html", "A successful counter-notice removes the strike.", "A successful counter-notice does not remove the strike.", "test_repeat_infringer_strikes"),
            ("eula.html", "We cannot see end-to-end encrypted files", "We can inspect encrypted files", "test_encrypted_links_and_eu_notice"),
            ("eula.html", "download limits apply", "downloads are unlimited", "test_encrypted_links_and_eu_notice"),
            ("eula.html", "EU users may also report allegedly illegal content to the same email or postal address above.", "", "test_encrypted_links_and_eu_notice"),
        )
        originals = {page: (ROOT / page).read_text(encoding="utf-8") for page in ("eula.html", "refund.html")}
        with tempfile.TemporaryDirectory() as directory:
            with patch(__name__ + ".ROOT", Path(directory)):
                for page, old, new, test in mutations:
                    with self.subTest(page=page, mutation=old):
                        self.assertEqual(originals[page].count(old), 1)
                        for name, markup in originals.items():
                            (ROOT / name).write_text(markup, encoding="utf-8")
                        baseline = unittest.TestResult()
                        PolicyTest(test).run(baseline)
                        self.assertTrue(baseline.wasSuccessful(), baseline.failures + baseline.errors)
                        (ROOT / page).write_text(originals[page].replace(old, new), encoding="utf-8")
                        result = unittest.TestResult()
                        PolicyTest(test).run(result)
                        self.assertTrue(result.failures, "Mutation survived")
                        self.assertFalse(result.errors, result.errors)

    def test_policy_update_dates(self):
        for page, updated in (("eula.html", 26), ("refund.html", 26)):
            with self.subTest(page=page):
                self.assertIn(f'<p class="policy-effective">Effective 28 November 2026. Last updated {updated} December 2026.</p>', (ROOT / page).read_text(encoding="utf-8"))

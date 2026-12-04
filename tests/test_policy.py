import re
import unittest
from html import unescape
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]


def text(markup):
    return " ".join(unescape(re.sub(r"<[^>]+>", "", markup)).split())


def section(page, anchor):
    markup = (ROOT / page).read_text(encoding="utf-8")
    return text(markup.split(f'<h2 id="{anchor}">', 1)[1].split("<h2", 1)[0])


class PolicyTest(unittest.TestCase):
    def test_sending_infrastructure_and_feedback(self):
        sending = section("eula.html", "acceptable-use")
        for clause in (
            "Krotri sends mail from its own mail servers, authenticated with SPF, DKIM, and DMARC.",
            "System notifications go through an EU email provider.",
            "handles hard bounces and spam complaints",
            "automatically suppresses bounced or complaining addresses",
            "may immediately throttle, suspend, or ban accounts",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, sending)
        self.assertNotRegex(sending, r"AWS|SES|SNS|Frankfurt|eu-central-1")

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
            "Mail to recipients outside Krotri carries no attachments; files are sent as end-to-end encrypted Drive links.",
            "New accounts cannot add files to any mail, whether as attachments or shared file links, until 7 days after their first payment.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, sending)

    def test_reported_shared_file_staff_review(self):
        sending = section("eula.html", "acceptable-use")
        for clause in (
            "Anyone who opens a shared file can report it.",
            "Reporting sends that file to Krotri staff for review.",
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
            "Contact legal@krotri.com to request review of a non-spam ban or restriction.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, bans)

    def test_summary_and_refund_match_spam_policy(self):
        eula = (ROOT / "eula.html").read_text(encoding="utf-8")
        summary = text(eula.split('<section class="policy-summary"', 1)[1].split("</section>", 1)[0])
        refund = section("refund.html", "abuse")
        for clause in (
            "Banned accounts forfeit prepaid fees and credit, with no refund except where applicable law requires one.",
            "No appeals for spam, except one review within 14 days of the ban if you believe your account was compromised; send the request to legal@krotri.com.",
        ):
            with self.subTest(clause=clause):
                self.assertIn(clause, summary)
                self.assertIn(clause, refund)
        self.assertIn("We may ban accounts for spam without notice.", summary)

    def test_policy_update_dates(self):
        for page in ("eula.html", "refund.html"):
            with self.subTest(page=page):
                self.assertIn('<p class="policy-effective">Effective 28 November 2026. Last updated 4 December 2026.</p>', (ROOT / page).read_text(encoding="utf-8"))

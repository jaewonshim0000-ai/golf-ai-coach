import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage, Section } from "@/components/legal/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Help",
  description: "How to reach GolfDoc, and answers to common questions about your account, swings and data.",
};

/** One answer, folded under its question. */
function Question({ title, className = "", children }: { title: string; className?: string; children: React.ReactNode }) {
  return (
    <details className={`border-b border-border pb-2 ${className}`}>
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">{title}</summary>
      <p>{children}</p>
    </details>
  );
}
/** The App Store's Support URL: a way to reach a person, then the answers players ask for most. */
export default function SupportPage() {
  return (
    <LegalPage title="Help" legal={false}>
      <Section title="Contact us" id="contact">
        <p>
          In the app, go to Profile → <Link href="/feedback">Send feedback</Link>: it reaches us directly. Or write to{" "}
          <a href={`mailto:${LEGAL.contact}`}>{LEGAL.contact}</a>.
        </p>
      </Section>

      <Section title="Common questions">
        <Question title="How do I film my swing?">
          One swing, in slow motion, with the phone on a stand at hip height, 3–4 m (10–13 ft) away, facing your chest or
          behind your hands along the target line. Keep your whole body in view, with room above for the club, in bright light.
        </Question>
        <Question title="How exact are swing scores?">
          They are a guide. Camera angle, light and frame rate change them. See &ldquo;What the coaching is, and is not&rdquo;
          in the <Link href="/terms">Terms</Link>.
        </Question>
        <Question title="I forgot my password">
          Tap <Link href="/reset">Forgot your password?</Link> on the sign-in screen and we&apos;ll email you a link.
        </Question>
        <Question title="How do I turn AI coaching off?">
          Profile → AI coaching. The app then writes your coaching from its own rules and sends nothing to the AI provider.
        </Question>
        <Question title="How do I get my data?">
          Profile → Download your data gives you your profile, rounds, practice and swing records as a file. To get a copy of
          your videos, write to us.
        </Question>
        <Question title="How do I change or cancel an iPhone plan?">
          Settings → your name → Subscriptions. Deleting your account doesn&apos;t cancel it. On a new phone, Profile → Plan →
          Restore purchases brings your plan back.
        </Question>
        <Question title="How do I change or cancel a website plan?" className="web-only stripe-only">
          Profile → Manage billing changes your card or cancels, and Profile → Upgrade to Pro moves you up. You keep your plan
          until the end of the month you paid for.
        </Question>
      </Section>

      {/* Google Play's account-deletion link points here: it must work without the app installed. */}
      <Section title="Delete your account" id="delete-account">
        <p>You can delete your GolfDoc account in the app or on this website, without the app installed:</p>
        <ul>
          <li>
            <Link href="/login">Sign in</Link>, open <Link href="/profile">Profile</Link>, tap <strong>Delete account</strong>{" "}
            and type &ldquo;delete&rdquo; to confirm.
          </li>
          <li>
            Can&apos;t sign in? Write to us (see <a href="#contact">Contact us</a>) from the address you signed up with,
            and we will delete it for you.
          </li>
        </ul>
        <p>
          Deleting removes your account, profile, swing videos, rounds, practice and questions to the coach straight away,
          and stops Premium or Pro bought on this website. A plan bought in the iPhone app is cancelled in Settings → your name → Subscriptions. Database backups can hold a copy for up to {LEGAL.backupDays} days. Stripe keeps
          payment records for as long as tax law requires. See the <Link href="/privacy">Privacy policy</Link>.
        </p>
      </Section>
    </LegalPage>
  );
}

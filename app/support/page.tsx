import type { Metadata } from "next";
import Link from "next/link";

import { LegalPage, Section } from "@/components/legal/legal-page";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Help",
  description: "How to reach GolfDoc, and answers to common questions about your account, swings and data.",
};

/** The App Store's Support URL: a way to reach a person, then the answers players ask for most. */
export default function SupportPage() {
  return (
    <LegalPage title="Help" legal={false}>
      <Section title="Contact us">
        <p>
          In the app, go to Profile → <Link href="/feedback">Send feedback</Link>: it reaches us directly. Or write to{" "}
          <a href={`mailto:${LEGAL.contact}`}>{LEGAL.contact}</a>. Tell us which screen you were on, what you tapped and what
          happened; a screenshot helps.
        </p>
      </Section>

      <Section title="Swings">
        <ul>
          <li>
            <strong>For the best analysis</strong>, film one swing in slow motion with the phone on a stand at hip height,
            3–4 m (10–13 ft) away, either facing your chest or behind your hands along the target line. Keep your whole body
            in view, with space above your head for the club, in bright, even light.
          </li>
          <li>
            <strong>Scores are a guide.</strong> They are worked out from ordinary video, so camera angle, light and frame
            rate change them. See &ldquo;What the coaching is, and is not&rdquo; in the <Link href="/terms">Terms</Link>.
          </li>
        </ul>
      </Section>

      <Section title="Your account">
        <ul>
          <li>
            <strong>Forgot your password?</strong> Tap <Link href="/reset">Forgot your password?</Link> on the sign-in screen and we&apos;ll email you a link to set a new one.
          </li>
          <li>
            <strong>AI coaching:</strong> turn it on or off in Profile → AI coaching. Off, the app writes your coaching from
            its own rules and sends nothing to the AI provider.
          </li>
          <li>
            <strong>Your data:</strong> Profile → Download my data gives you your profile, rounds, practice and swing records as a file. Video files are not part of it; to get a copy of those, write to us.
          </li>
          <li>
            <strong>Delete your account:</strong> Profile → Delete account removes your account, videos and records at once,
            and stops Premium or Pro bought on this website.
          </li>
          <li>
            <strong>Bought in the iPhone app:</strong> change or cancel Premium and Pro in Settings → your name →
            Subscriptions. Deleting your account doesn&apos;t cancel them. On a new phone, Profile → Plan → Restore purchases
            brings your plan back.
          </li>
          <li className="web-only stripe-only">
            <strong>Bought on this website:</strong> Profile → Manage billing changes your card or
            cancels, and Profile → Upgrade to Pro moves you up. You keep your plan until the end of the month you paid for.
          </li>
        </ul>
      </Section>
    </LegalPage>
  );
}

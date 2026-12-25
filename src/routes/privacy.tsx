import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PublicNav } from "@/components/public/public-nav";
import { PublicFooter } from "@/components/public/public-footer";
import { canonicalLinks, ogUrlMeta } from "@/lib/canonical";
import { TURNSTILE_SITE_KEY } from "@/lib/captcha";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — Cognition AI" },
      {
        name: "description",
        content: "How Cognition AI collects, uses and protects your data.",
      },
      { property: "og:title", content: "Privacy Policy — Cognition AI" },
      {
        property: "og:description",
        content: "How Cognition AI collects, uses and protects your data.",
      },
      ...ogUrlMeta("/privacy"),
    ],
    links: canonicalLinks("/privacy"),
  }),
  component: PrivacyPage,
});

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[17px] font-medium tracking-[-0.02em] text-foreground">{title}</h2>
      <div className="mt-3 space-y-3 text-[14px] leading-relaxed text-text-muted">{children}</div>
    </section>
  );
}

function PrivacyPage() {
  return (
    <div className="horizon min-h-screen">
      <PublicNav />

      <main className="mx-auto w-full max-w-[1180px] px-5 sm:px-8">
        <section className="mx-auto max-w-[860px] pb-8 pt-14 sm:pt-20">
          <h1 className="text-[32px] sm:text-[40px] font-medium tracking-[-0.02em] text-foreground">
            Privacy Policy
          </h1>
          <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-text-muted">
            Effective date: 25 December 2026.
          </p>
        </section>

        <div className="mx-auto mb-20 max-w-[860px] space-y-10 paper sheet rounded-[28px] p-6 sm:p-10">
          <Section title="Who we are">
            <p>
              Cognition AI ("we", "us") is a workspace for planning, creating and organising
              content. It is operated by Md Farhan Akhter.
            </p>
          </Section>

          <Section title="What we collect">
            <p>We collect the information needed to run your workspace:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Account details — your name and email address, and the profile picture of your
                Google account if you sign in with Google. If your account has a password, we store
                only a scrambled form of it, never the password itself.
              </li>
              <li>
                Content you create or upload — scripts, chat messages and attachments, generated
                images and thumbnails, projects, planner items, saved memories, agent runs, and
                files you add to your workspace.
              </li>
              <li>
                What you tell the AI about yourself under Settings, Personalisation, if you fill it
                in.
              </li>
              <li>Usage — which tools you used, when, and how many credits they cost.</li>
              <li>
                Security data — sign-in sessions and a log of sensitive account actions (for example
                a password change), which can include your IP address and browser.
              </li>
            </ul>
          </Section>

          <Section title="How we use it">
            <p>
              We use your data to operate Cognition AI: to save and display your projects, planner
              and files; to process your prompts through our AI providers and return results to you;
              to authenticate your sessions; and to send account-related email (for example,
              password resets).
            </p>
          </Section>

          <Section title="Third-party processors">
            <p>
              Cognition AI relies on a small number of infrastructure providers to operate. Data is
              shared with them only as needed to provide the service:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Vercel — hosts the website and processes every request to it.</li>
              <li>Neon — hosts our database: your account and everything you write here.</li>
              <li>
                Groq and OpenRouter — process AI chat, script, agent and other text requests,
                including the parts of your files and saved memories used to answer them.
              </li>
              <li>
                Cloudflare Workers AI — generates AI images and thumbnails, and indexes your
                knowledge base and memories so they can be searched.
              </li>
              <li>Cloudinary — stores uploaded files and generated images.</li>
              <li>Resend — delivers account emails such as password resets.</li>
              <li>
                Polar.sh — processes payments and manages subscriptions for paid plans, as your
                Merchant of Record. It receives your details only when you buy something, and paid
                plans aren't on sale yet.
              </li>
              <li>
                Sentry — receives technical reports when something breaks, without your account
                details.
              </li>
              {TURNSTILE_SITE_KEY ? (
                <li>
                  Cloudflare Turnstile — checks that sign-ups and sign-ins come from people, using
                  your IP address and browser details.
                </li>
              ) : null}
              <li>
                Google — signs you in when you choose "Continue with Google", and serves your Google
                profile picture.
              </li>
            </ul>
            <p>
              Please don't put passwords, health or financial details, or other people's private
              information in AI prompts. We only use AI models whose providers say they do not
              collect prompts for training; some may keep them for a short time to prevent abuse.
            </p>
          </Section>

          <Section title="Cookies and local storage">
            <p>We use two categories, and only one is optional:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong className="text-foreground">Necessary</strong> — a session cookie that keeps
                you signed in, your light or dark choice until you close the tab, and the text you
                are working on in Chat and the studios, so it isn't lost. That text stays on your
                device for up to a week and is removed when you sign out. These can't be turned off;
                they're required for what you're using.
              </li>
              <li>
                <strong className="text-foreground">Preferences</strong> — local storage keeping
                your theme choice, whether the side panel is open, and which chats you pinned, so
                they apply instantly on your next visit. This is optional: you can accept or reject
                it from the cookie banner shown on your first visit, or change your mind at any time
                by clearing your browser's local storage for this site.
              </li>
            </ul>
            <p>We do not use third-party advertising or tracking cookies of any kind.</p>
          </Section>

          <Section title="We do not sell your data">
            <p>
              We do not sell or share your personal information to third parties for money or for
              their own advertising purposes. Data is shared only with the infrastructure processors
              listed above, solely to operate Cognition AI on your behalf.
            </p>
          </Section>

          <Section title="Data retention and deletion">
            <p>
              We keep your account data for as long as your account remains active. You can delete
              individual files, projects, chats and saved memories at any time. Deleting a chat also
              deletes its attachments. The usage record stays (which tool, when, how many credits),
              without the text. You can delete your whole account yourself from Settings; you don't
              need to contact us.
            </p>
            <p>
              Deleting your account is immediate and permanent: your account record, projects,
              files, chats and AI generations are removed from our live database, and your uploaded
              files, generated images and thumbnails, and profile photo are removed from our storage
              provider. A copy may still exist in database backups for up to 30 days before those
              backups are deleted.
            </p>
            <p>
              Entries in our security log, including the IP address and browser, are deleted once
              they are more than 90 days old. If you delete your account before then, its entries
              stay until that point, no longer linked to you.
            </p>
          </Section>

          <Section title="Your rights">
            <p>
              Depending on where you live (for example under the EU/UK GDPR or the California
              CCPA/CPRA), you may have the right to:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Know what personal data we hold about you and request a copy (access / right to
                know).
              </li>
              <li>Correct inaccurate personal data (rectification).</li>
              <li>
                Delete your personal data (erasure / right to delete) — you can do this yourself at
                any time from Settings, with no need to contact us.
              </li>
              <li>
                Receive your data in a portable format (data portability) — Settings, Account has a
                download button.
              </li>
              <li>Object to, or request we restrict, certain processing.</li>
              <li>Not be discriminated against for exercising any of these rights.</li>
            </ul>
            <p>
              As stated above, we do not sell or share your personal information, so there is no
              "opt-out of sale" to request. To exercise any of these rights, contact us at{" "}
              <a href="mailto:edev351@gmail.com" className="text-accent-brand hover:underline">
                edev351@gmail.com
              </a>
              . We'll respond within a reasonable time and may need to verify your identity first.
            </p>
          </Section>

          <Section title="Children's privacy">
            <p>
              Cognition AI is not directed at children and is not intended for use by anyone under
              16.
            </p>
          </Section>

          <Section title="Changes to this policy">
            <p>
              We may update this policy as Cognition AI evolves. Material changes will be reflected
              by updating the effective date above.
            </p>
          </Section>

          <Section title="Contact">
            <p>
              Questions about this policy can be sent to{" "}
              <a href="mailto:edev351@gmail.com" className="text-accent-brand hover:underline">
                edev351@gmail.com
              </a>
              .
            </p>
          </Section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { PublicNav } from "@/components/public/public-nav";
import { PublicFooter } from "@/components/public/public-footer";
import { canonicalLinks, ogUrlMeta } from "@/lib/canonical";
import { TURNSTILE_SITE_KEY } from "@/lib/captcha";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy Policy — CreatorOS AI" },
      {
        name: "description",
        content: "How CreatorOS AI collects, uses and protects your data.",
      },
      { property: "og:title", content: "Privacy Policy — CreatorOS AI" },
      {
        property: "og:description",
        content: "How CreatorOS AI collects, uses and protects your data.",
      },
      ...ogUrlMeta("/privacy"),
    ],
    links: canonicalLinks("/privacy"),
  }),
  component: PrivacyPage,
});

function Section({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-28">
      <h2 className="text-[17px] font-medium tracking-[-0.02em] text-foreground">{title}</h2>
      <div className="mt-3 space-y-3 text-[14px] leading-relaxed text-text-muted">{children}</div>
    </section>
  );
}

const B = ({ children }: { children: ReactNode }) => (
  <strong className="font-medium text-foreground">{children}</strong>
);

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
              CreatorOS AI ("CreatorOS", "we", "us") is a workspace for planning, creating and
              organising content. It is operated by Md Farhan Akhter, who decides how your data is
              used and answers privacy questions and complaints. How to write to us is under
              "Contact", at the end.
            </p>
          </Section>

          <Section title="What we collect and why">
            <p>
              We collect only what the workspace needs. Each item ends with the reason the law asks
              us to name (under the GDPR, the "legal basis").
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <B>Account details:</B> your name, email address and, if you sign in with Google,
                your Google profile picture. If your account has a password, we store only a
                scrambled form of it. Used to give you an account and sign you in. Reason: our
                agreement with you.
              </li>
              <li>
                <B>What you create or upload:</B> scripts, chats and attachments, pictures,
                thumbnails, projects, planner items, saved memories, agent runs and files. Used to
                save your work and make what you ask for. Reason: our agreement with you.
              </li>
              <li>
                <B>What you tell the AI about yourself</B> under Settings, Personalisation. Used to
                fit answers to you. Reason: your consent. Clear the text to take it back.
              </li>
              <li>
                <B>Usage:</B> which tools you used, when, and what they cost in credits. Used to
                apply the limits. Reason: our agreement with you.
              </li>
              <li>
                <B>Security data:</B> sign-ins and a log of sensitive account actions, such as a
                password change, which can include your IP address and browser. Used to protect
                accounts and stop abuse. Reason: our legitimate interest in keeping the service
                safe.
              </li>
              <li>
                <B>Messages you send us</B> with the feedback form or by email. They arrive in our
                inbox with your name and email address, so we can answer. Reason: our legitimate
                interest in helping you.
              </li>
              <li>
                <B>Theme and side panel choice</B> on your device. Reason: your consent.
              </li>
            </ul>
            <p>
              Without your account details we can't give you an account. Everything else is up to
              you. We make no decisions about you by computer alone that have legal or similarly
              serious effects.
            </p>
          </Section>

          <Section title="Your messages and our AI providers" id="ai">
            <p>
              Chat and the studios are answered by AI, not by a person. When you press send, your
              message, the files and saved memories needed to answer it, and your personalisation
              text go to the AI providers listed below, who process them to write the reply. We save
              the chat so you can come back to it. By sending a message you agree to this.
            </p>
            <p>
              Please don't put passwords, health or financial details, or other people's private
              information in it. We only use AI models whose providers say they do not collect
              prompts for training; some may keep them for a short time to prevent abuse.
            </p>
            <p>
              Before a picture is made, an AI at Groq reads your description to refuse sexual
              pictures and ones that could mislead about or hurt a real person. If you think it got
              yours wrong, write to us.
            </p>
            <p>
              We don't record your screen, your mouse or what you type before you send it, and we
              use no analytics, advertising pixels or session recording.
            </p>
          </Section>

          <Section title="Third-party processors">
            <p>
              CreatorOS relies on a small number of infrastructure providers to operate. Data is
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
              <li>
                GitHub — makes and keeps a daily encrypted backup of our database, for up to 30
                days, in a private place.
              </li>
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
              These companies work in several countries, many of them in the United States, so your
              data is likely to be handled outside the country you live in. Their data processing
              terms set the safeguards for that. Write to us to ask which ones apply.
            </p>
          </Section>

          <Section title="Cookies and local storage">
            <p>We use two categories, and only one is optional:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <strong className="text-foreground">Necessary</strong> — a session cookie that keeps
                you signed in, your light or dark choice until you close the tab, this cookie
                choice, the chats you pinned, and the text you are working on in Chat and the
                studios, so it isn't lost. That text stays on your device for up to a week and is
                removed when you sign out. These can't be turned off; they're required for what
                you're using.
              </li>
              <li>
                <strong className="text-foreground">Preferences</strong> — local storage keeping
                your theme and whether the side panel is open, so they apply at once on your next
                visit. This is off until you accept it. Change your mind at any time with "Cookie
                choices", at the bottom of every public page and in Settings, Account. Saying no
                removes what was kept.
              </li>
            </ul>
            <p>
              We do not use advertising or tracking cookies of any kind. We don't follow you across
              other websites and let nobody else do so here, so "Do Not Track" and Global Privacy
              Control signals have nothing to switch off.
            </p>
          </Section>

          <Section title="Emails we send">
            <p>
              We only send emails about your account, such as a password reset, a confirmation of
              your address, or an answer to something you asked us. We send no marketing email. If
              that ever changes, we will ask you first, and every such email will have a working
              unsubscribe link and our postal address.
            </p>
          </Section>

          <Section title="We do not sell your data">
            <p>
              We do not sell or share your personal information to third parties for money or for
              their own advertising purposes. Data is shared only with the infrastructure processors
              listed above, solely to operate CreatorOS on your behalf.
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
              A sign-in record, with its IP address and browser, goes when you sign out or delete
              your account. We keep emails and feedback you send us only while we need them to help
              you.
            </p>
            <p>
              Entries in our security log, including the IP address and browser, are deleted once
              they are more than a year old. If you delete your account before then, its entries
              stay until that point, no longer linked to you. Whether you are old enough to use
              CreatorOS is kept as long as your account.
            </p>
          </Section>

          <Section title="Your rights">
            <p>You can do these yourself, at any time and for free:</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                <B>See and take your data:</B> Settings, Account, "Export your data" downloads it as
                a file other programs can read.
              </li>
              <li>
                <B>Correct it:</B> edit your name, your work and your memories where they are shown.
              </li>
              <li>
                <B>Delete it:</B> single items where they are, or everything with Settings, Account,
                "Delete account".
              </li>
              <li>
                <B>Take back consent:</B> "Cookie choices" for this device, and Settings,
                Personalisation for what you told the AI. It doesn't undo what was done before.
              </li>
            </ul>
            <p>
              You can also ask us what we hold and who received it, to stop or limit a use, or to
              look at a use based on our legitimate interest again, and complain about how we
              handled your data. Using a right never costs you anything here.
            </p>
            <ul className="list-disc space-y-2 pl-5">
              <li>
                <B>EU, UK and similar countries:</B> you can also complain to the data protection
                authority where you live.
              </li>
              <li>
                <B>India:</B> you can name someone to use these rights for you if you die or can't
                act yourself. If our answer doesn't settle your complaint, you can take it to the
                Data Protection Board of India.
              </li>
              <li>
                <B>California:</B> you can ask to know, correct and delete, yourself or through
                someone you authorise.
              </li>
            </ul>
            <p>
              As stated above, we do not sell or share your personal information, so there is no
              "opt-out of sale" to request. To exercise any of these rights, contact us at{" "}
              <a href="mailto:edev351@gmail.com" className="text-accent-brand hover:underline">
                edev351@gmail.com
              </a>
              . We answer within 30 days, and may first ask you to show that the account is yours.
            </p>
          </Section>

          <Section title="If something goes wrong">
            <p>
              Data is encrypted on its way to us, passwords are scrambled, and each person can reach
              only their own work. If a breach still puts your data at risk, we will tell you what
              happened, what it could mean and what to do, without undue delay, and inform the
              authorities the law names.
            </p>
          </Section>

          <Section title="Age">
            <p>
              CreatorOS is for people aged 16 or over, and 18 or over in India, where younger people
              need a parent's verified consent that we can't take. We ask everyone once for the
              month and year they were born, and people aged 16 or 17 whether they live in India. We
              keep only whether you can use CreatorOS, not your answers. If you believe a child has
              an account, write to us and we will delete it.
            </p>
          </Section>

          <Section title="Changes to this policy">
            <p>
              We may update this policy as CreatorOS changes, and will change the date above when we
              do. If we want to use your data for something new that needs your consent, we will ask
              first.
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

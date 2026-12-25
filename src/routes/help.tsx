import { createFileRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { CREDIT_ESTIMATES, scriptGenerateCost } from "@/lib/credits";
import { PictureChecker } from "@/components/public/picture-checker";
import { PublicNav } from "@/components/public/public-nav";
import { PublicFooter } from "@/components/public/public-footer";
import { canonicalLinks, ogUrlMeta } from "@/lib/canonical";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: "Help & FAQ — CreatorOS AI" },
      {
        name: "description",
        content: "Answers to common questions about using CreatorOS AI.",
      },
      { property: "og:title", content: "Help & FAQ — CreatorOS AI" },
      {
        property: "og:description",
        content: "Answers to common questions about using CreatorOS AI.",
      },
      ...ogUrlMeta("/help"),
    ],
    links: canonicalLinks("/help"),
  }),
  component: HelpPage,
});

function Question({ q, children }: { q: string; children: ReactNode }) {
  return (
    <div className="border-b border-border-subtle py-6 first:pt-0 last:border-b-0">
      <h3 className="text-[15px] font-medium tracking-[-0.01em] text-foreground">{q}</h3>
      <div className="mt-2 space-y-2 text-[14px] leading-relaxed text-text-muted">{children}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[17px] font-medium tracking-[-0.02em] text-foreground">{title}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function HelpPage() {
  return (
    <div className="horizon min-h-screen">
      <PublicNav />

      <main className="mx-auto w-full max-w-[1180px] px-5 sm:px-8">
        <section className="mx-auto max-w-[860px] pb-8 pt-14 sm:pt-20">
          <h1 className="text-[32px] sm:text-[40px] font-medium tracking-[-0.02em] text-foreground">
            Help &amp; FAQ
          </h1>
          <p className="mt-4 max-w-2xl text-[14px] leading-relaxed text-text-muted">
            Answers to the questions that come up most. Can't find yours? Use the feedback button in
            the app, or email{" "}
            <a
              href="mailto:edev351@gmail.com"
              className="text-foreground underline underline-offset-4"
            >
              edev351@gmail.com
            </a>
            .
          </p>
        </section>

        <div className="mx-auto mb-20 max-w-[860px] space-y-10 paper sheet rounded-[28px] p-6 sm:p-10">
          <Section title="Getting started">
            <Question q="How do I create an account?">
              <p>
                Use "Continue with Google" on the sign-up page. Signing up with an email and
                password isn't open yet. Every new account is on the Free plan, with this month's
                free credits ready to use.
              </p>
            </Question>
            <Question q="I forgot my password — what now?">
              <p>
                We can't send reset emails yet. Use "Continue with Google" with the same email
                address: it opens the same account.
              </p>
            </Question>
          </Section>

          <Section title="Credits &amp; plans">
            <Question q="What are credits, and what uses them?">
              <p>
                One credit is 1,000 AI tokens, which is about 750 words read and written by the AI.
                A chat reply usually costs {CREDIT_ESTIMATES.chat.typical} credits (at most{" "}
                {CREDIT_ESTIMATES.chat.max}), a script {scriptGenerateCost(false, "fast").typical}{" "}
                (at most {scriptGenerateCost(false, "fast").max}), and pictures have a fixed price.
                Rest the pointer on a button to see its price. The highest price is held while the
                AI works, then you pay only for what was used. Work that fails or that you stop
                costs nothing.
              </p>
            </Question>
            <Question q="What happens if I run out of credits?">
              <p>
                AI tools pause until your balance renews next month; everything you made stays.
                There is also a daily share, because everyone here uses the same free AI allowance.
                It starts again every day. The AI usage page shows both, and the time of the reset
                where you are. The planned Scale plan has no monthly limit, only a daily fair-use
                one.
              </p>
            </Question>
            <Question q="How do I upgrade, downgrade or cancel?">
              <p>
                Paid plans aren't available yet, so everyone is on the free plan. If you already
                have a subscription, use "Manage billing" on the Billing page to change or cancel
                it.
              </p>
            </Question>
          </Section>

          <Section title="The studios">
            <Question q="What's the difference between the four AI tools?">
              <p>
                <strong>AI Chat</strong> is open-ended conversation. It can look things up in your
                own saved memories and indexed files, but not on the web.{" "}
                <strong>Script Studio</strong> drafts and refines scripts for short and long videos.{" "}
                <strong>Image Studio</strong> generates and edits standalone images.{" "}
                <strong>Thumbnail Studio</strong> is purpose-built for platform-sized thumbnails,
                including text overlays and crop presets.
              </p>
            </Question>
            <Question q="Can I come back to something I generated earlier?">
              <p>
                Yes. The Library keeps your chats, scripts, images and thumbnails. "Edit again"
                opens one in the studio it came from.
              </p>
            </Question>
          </Section>

          <Section title="Organizing your work">
            <Question q="What's a Project, and how is it different from Files?">
              <p>
                A Project groups related content — scripts, images, thumbnails, files and chats —
                around one deliverable or campaign. Files is a flat workspace drive for anything you
                upload directly; individual files can still be linked to a Project from their menu.
              </p>
            </Question>
            <Question q="How do I schedule content?">
              <p>
                Content Planner gives you a calendar to plan what comes out when. It doesn't post
                for you. You can create an item directly there, or send a generated thumbnail to it
                via "Add to planner" in Thumbnail Studio.
              </p>
            </Question>
          </Section>

          <Section title="Account &amp; privacy">
            <Question q="How do I delete my account?">
              <p>
                Open Settings, then Account, and choose Delete. It removes your profile, projects,
                files, chats, generated work and sessions for good. If you sign in with Google, you
                may be asked to sign in once more first. See the{" "}
                <a href="/privacy" className="text-accent-brand hover:underline">
                  Privacy Policy
                </a>{" "}
                for what's collected and how it's used.
              </p>
            </Question>
            <Question q="Was this picture made here?">
              <p>
                Pictures exported from CreatorOS AI carry two marks you can't see: a note in the
                file, and a faint pattern in the picture that stays when a website saves it again or
                makes it smaller. Choose a picture to check. It never leaves your device.
              </p>
              <PictureChecker />
            </Question>
            <Question q="How do I report a problem with someone's content, or with my data?">
              <p>
                Write to the address on this page. The{" "}
                <a href="/terms" className="text-accent-brand hover:underline">
                  Terms of Service
                </a>{" "}
                say what to include when you report content, and the Privacy Policy lists your
                rights over your data.
              </p>
            </Question>
          </Section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

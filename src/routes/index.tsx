import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  GalleryThumbnails,
  FileText,
  FolderKanban,
  Image as ImageIcon,
  Lightbulb,
  MessagesSquare,
  Send,
  Sparkles,
  CalendarRange,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { PublicFooter } from "@/components/public/public-footer";
import { Mascot } from "@/components/brand/mascot";
import { Reveal } from "@/components/brand/reveal";
import { Button } from "@/components/ui/button";
import { canonicalLinks, ogUrlMeta, absoluteUrl } from "@/lib/canonical";
import { CHECKOUT_ENABLED, PLANS } from "@/lib/credits";

/**
 * JSON-LD structured data for the homepage -- rendered via TanStack Router's
 * built-in "script:ld+json" meta key (see headContentUtils.js: any meta
 * entry with this key is emitted as a real <script type="application/ld+json">
 * tag, HTML-escaped). Helps search engines show CreatorOS as a real software
 * product (name, category, pricing) rather than just an untyped page.
 */
function structuredData() {
  const siteUrl = absoluteUrl("/");
  return [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "CreatorOS AI",
      url: siteUrl,
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "CreatorOS AI",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: siteUrl,
      description:
        "AI-powered workspace for content creators: script writing, AI chat, image and thumbnail generation, content planning and file organisation in one place.",
      offers: Object.values(PLANS)
        // Paid plans can't be bought yet, so search engines must not advertise them.
        .filter((plan) => CHECKOUT_ENABLED || plan.monthlyPriceUsd === 0)
        .map((plan) => ({
          "@type": "Offer",
          name: `${plan.name} plan`,
          price: String(plan.monthlyPriceUsd),
          priceCurrency: "USD",
          ...(plan.monthlyPriceUsd === 0 ? {} : { billingIncrement: "P1M" }),
        })),
    },
  ];
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      // Cast needed: this project's pinned @tanstack/react-router version
      // types head().meta narrower (raw HTMLMetaElement props) than the
      // "script:ld+json" key the framework's own runtime actually renders as
      // a real <script type="application/ld+json"> tag -- confirmed by
      // reading node_modules/@tanstack/react-router/dist/esm/headContentUtils.js
      // directly, per this project's "verify library APIs" convention.
      ...(structuredData().map((data) => ({ "script:ld+json": data })) as unknown as Array<{
        name: string;
        content: string;
      }>),
      {
        title: "CreatorOS AI — AI Content Creation & Planning Workspace for Creators",
      },
      {
        name: "description",
        content:
          "CreatorOS is an AI-powered workspace for content creators: write scripts, chat with AI, generate images and thumbnails, plan your content calendar and keep every file organised in one place.",
      },
      {
        name: "keywords",
        content:
          "AI content creation, AI script writer, AI thumbnail generator, content planner, creator workspace, AI image generator for creators",
      },
      { property: "og:title", content: "CreatorOS AI" },
      {
        property: "og:description",
        content: "Everything you create. One workspace.",
      },
      ...ogUrlMeta("/"),
    ],
    links: [
      ...canonicalLinks("/"),
      // The clouds count as the page's largest picture on phones, and CSS alone asks for them late.
      { rel: "preload", href: "/hero/cloud.webp", as: "image", fetchPriority: "high" },
    ],
  }),
  component: Landing,
});

const steps = [
  { label: "Idea", icon: Lightbulb, body: "Capture what you want to make." },
  { label: "Plan", icon: CalendarRange, body: "Map it to your content calendar." },
  { label: "Create", icon: Sparkles, body: "Write and generate with AI." },
  { label: "Organise", icon: FolderKanban, body: "Keep files and projects together." },
  { label: "Publish", icon: Send, body: "Take it to your audience." },
];

const capabilities = [
  {
    icon: MessagesSquare,
    title: "AI Chat",
    body: "A conversational workspace for ideation, rewriting and research.",
  },
  {
    icon: FileText,
    title: "Script Studio",
    body: "Draft, structure and refine long-form scripts with AI assistance.",
  },
  {
    icon: Sparkles,
    title: "Image Studio",
    body: "Generate and iterate on brand-consistent imagery and assets.",
  },
  {
    icon: ImageIcon,
    title: "Thumbnail Studio",
    body: "Compose click-worthy thumbnails from layout presets and prompts.",
  },
];

const valueProps = [
  "One workspace",
  "Connected workflow",
  "AI tools built in",
  "Organised projects & assets",
];

const tools = [
  { label: "AI Chat", to: "/chat", icon: MessagesSquare },
  { label: "Script Studio", to: "/script-studio", icon: FileText },
  { label: "Image Studio", to: "/image-studio", icon: ImageIcon },
  { label: "Thumbnail Studio", to: "/thumbnail-studio", icon: GalleryThumbnails },
] as const;

function Landing() {
  return (
    <div className="horizon min-h-screen overflow-x-clip">
      <div className="peak">
        <div className="peak-sky" aria-hidden="true">
          <i className="peak-night" />
          <i className="peak-day" />
        </div>
        <div className="peak-shade" aria-hidden="true" />
        <div className="peak-cloud peak-cloud-a" aria-hidden="true" />
        <div className="peak-cloud peak-cloud-b" aria-hidden="true" />
        <PublicNav />
        <section className="peak-copy mx-auto flex max-w-[900px] flex-col items-center px-5 pt-[clamp(1.75rem,8svh,6rem)] text-center">
          <h1 className="text-[min(2.25rem,9.3vw)] font-medium leading-[1.02] tracking-[-0.038em] text-foreground md:text-[clamp(2.6rem,min(5.4vw,9.5svh),4.9rem)]">
            Everything you create.
            <br />
            <em className="font-display text-[1.1em] tracking-[-0.015em]">One workspace.</em>
          </h1>
          <p className="mt-5 max-w-[600px] text-[15px] leading-relaxed text-text-muted text-pretty sm:text-[17px]">
            CreatorOS is where you plan your content, write scripts and chat with AI, generate
            images and thumbnails, and keep every file and project together — one workspace instead
            of five separate tools.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-2.5">
            <Button asChild size="lg" className="cta h-12 rounded-full px-7 text-[15px]">
              <Link to="/signup">
                Get Started <ArrowRight className="size-4" />
              </Link>
            </Button>
            <a
              href="#how-it-works"
              className="flex h-12 items-center rounded-full bg-surface px-6 text-[15px] text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-surface-2"
            >
              See how it works
            </a>
          </div>
        </section>
        <nav
          aria-label="Tools"
          className="mt-auto grid grid-cols-2 gap-2 px-4 pb-8 pt-10 sm:flex sm:justify-center"
        >
          {tools.map((t) => (
            <Link
              key={t.to}
              to={t.to}
              className="flex h-11 items-center justify-center gap-2 rounded-full bg-surface px-4 text-[14px] text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-surface-2 sm:px-5"
            >
              <t.icon className="size-4" aria-hidden="true" />
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      <div>
        <main className="mx-auto w-full max-w-[1120px] px-5 sm:px-8">
          {/* What is CreatorOS */}
          <section id="about" className="py-16 sm:py-24">
            <h2 className="sr-only">About</h2>
            <Reveal>
              <p className="mx-auto max-w-4xl text-[clamp(1.375rem,2.6vw,1.875rem)] leading-[1.4] tracking-[-0.01em] text-foreground text-balance sm:text-center">
                CreatorOS is a workspace built for people who make content for a living — planning
                what to publish, writing and generating it with AI, and keeping every file and
                project organised, without stitching together a dozen separate apps.
              </p>
            </Reveal>
          </section>

          {/* How it works */}
          <section id="how-it-works" className="scroll-mt-20">
            <Reveal className="rounded-[2rem] bg-surface p-6 sm:p-10">
              <h2 className="text-[clamp(1.75rem,3.6vw,2.6rem)] font-medium leading-[1.08] tracking-[-0.032em] text-foreground">
                How it works
              </h2>
              <ol className="mt-8 grid sm:mt-10 gap-8 sm:grid-cols-5 sm:gap-4">
                {steps.map((step, i) => (
                  <li
                    key={step.label}
                    data-stagger=""
                    style={{ "--i": i } as React.CSSProperties}
                    className="relative pl-14 before:absolute before:left-5 before:top-11 before:h-[calc(100%+0.5rem)] before:w-px before:bg-border last:before:hidden sm:pl-0 sm:pt-14 sm:before:left-12 sm:before:top-5 sm:before:h-px sm:before:w-[calc(100%-2rem)]"
                  >
                    <span className="absolute left-0 top-0 grid size-10 place-items-center rounded-full bg-surface-2">
                      <step.icon className="size-4 text-accent-brand" aria-hidden="true" />
                    </span>
                    <h3 className="text-[15px] font-medium tracking-[-0.01em] text-foreground">
                      {step.label}
                    </h3>
                    <p className="mt-1 text-[14px] leading-relaxed text-text-muted">{step.body}</p>
                  </li>
                ))}
              </ol>
            </Reveal>
          </section>

          {/* Core AI capabilities */}
          <section className="py-16 sm:py-24">
            <Reveal className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
              <h2 className="self-start text-[clamp(1.75rem,3.6vw,2.6rem)] font-medium leading-[1.08] tracking-[-0.032em] text-foreground text-balance lg:sticky lg:top-24">
                Core AI capabilities
              </h2>
              <ul className="divide-y divide-border-subtle border-y border-border-subtle">
                {capabilities.map((c, i) => (
                  <li
                    key={c.title}
                    data-stagger=""
                    style={{ "--i": i } as React.CSSProperties}
                    className="flex gap-5 py-7"
                  >
                    <c.icon className="mt-1 size-5 shrink-0 text-accent-brand" aria-hidden="true" />
                    <div>
                      <h3 className="text-[18px] font-medium tracking-[-0.015em] text-foreground">
                        {c.title}
                      </h3>
                      <p className="mt-1.5 max-w-md text-[15px] leading-relaxed text-text-muted">
                        {c.body}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </Reveal>
          </section>

          {/* Value proposition */}
          <section>
            <Reveal className="grid gap-6 rounded-[2rem] bg-surface p-6 sm:p-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
              <h2 className="text-[clamp(1.75rem,3.6vw,2.6rem)] font-medium leading-[1.08] tracking-[-0.032em] text-foreground">
                Why one workspace
              </h2>
              <div>
                <p className="text-[17px] leading-relaxed text-text-muted">
                  Switching tools breaks momentum. CreatorOS keeps planning, AI generation and your
                  files in the same place, so a script you draft in the morning is right there when
                  you build the thumbnail for it in the afternoon.
                </p>
                <ul className="mt-6 flex flex-wrap gap-2">
                  {valueProps.map((v, i) => (
                    <li
                      key={v}
                      data-stagger=""
                      style={{ "--i": i } as React.CSSProperties}
                      className="rounded-full bg-surface-2 px-4 py-2 text-[13px] text-text-muted"
                    >
                      {v}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          </section>

          {/* Final CTA */}
          <section className="py-20 text-center sm:py-28">
            <Reveal>
              {/* Peak-end: the page closes on the happy trio, not on a footer. */}
              <div aria-hidden="true" className="mb-8 flex justify-center gap-4">
                <Mascot kind="scribe" mood="done" className="mascot-wrap size-16" />
                <Mascot kind="lens" mood="done" className="mascot-wrap size-16" />
                <Mascot kind="planner" mood="done" className="mascot-wrap size-16" />
              </div>
              <h2 className="mx-auto max-w-2xl text-[clamp(2rem,4.6vw,3.4rem)] font-medium leading-[1.06] tracking-[-0.035em] text-foreground text-balance">
                Create your next piece of content in{" "}
                <em className="font-display text-[1.1em] tracking-[-0.015em]">one workspace.</em>
              </h2>
              <div className="mt-9 flex justify-center">
                <Button asChild size="lg" className="cta h-11 rounded-full px-7 text-[15px]">
                  <Link to="/signup">
                    Get Started <ArrowRight className="size-4" />
                  </Link>
                </Button>
              </div>
            </Reveal>
          </section>
        </main>

        <PublicFooter />
      </div>
    </div>
  );
}

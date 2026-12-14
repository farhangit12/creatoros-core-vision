import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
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
import { Atmosphere } from "@/components/brand/atmosphere";
import { HeroScene } from "@/components/brand/hero-scene";
import { Mascot } from "@/components/brand/mascot";
import { Reveal } from "@/components/brand/reveal";
import { Button } from "@/components/ui/button";
import { canonicalLinks, ogUrlMeta, absoluteUrl } from "@/lib/canonical";
import { PLANS } from "@/lib/credits";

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
      offers: Object.values(PLANS).map((plan) => ({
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
    links: canonicalLinks("/"),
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

/* The three tools as friends floating over the scene. */
function HeroArt() {
  const trio = [
    { kind: "scribe", label: "Scripts", pos: "left-[4%] top-[6%]", f: "float" },
    { kind: "lens", label: "Images", pos: "right-[0%] top-[38%]", f: "float float-b" },
    { kind: "planner", label: "Plan", pos: "left-[-4%] top-[50%]", f: "float float-c" },
  ] as const;
  return (
    <div
      aria-hidden="true"
      className="relative mx-auto aspect-[4/5] w-full max-w-[360px] lg:aspect-square"
    >
      {trio.map((t) => (
        <div
          key={t.kind}
          className={`${t.f} mascot-wrap absolute flex flex-col items-center gap-1.5 ${t.pos}`}
        >
          <Mascot kind={t.kind} className="size-[76px] sm:size-24" />
          <span className="rounded-full border border-border bg-surface px-2.5 py-1 text-[11px] text-text-muted shadow-floating">
            {t.label}
          </span>
        </div>
      ))}
    </div>
  );
}

function Landing() {
  return (
    <div className="world relative min-h-screen overflow-x-clip bg-background">
      <Atmosphere>
        <HeroScene />
      </Atmosphere>
      <div className="relative z-10">
        <PublicNav />

        <main className="mx-auto w-full max-w-[1120px] px-5 sm:px-8">
          {/* Hero */}
          <section className="grid items-center gap-14 pb-24 pt-12 sm:pt-20 lg:grid-cols-[1.35fr_0.65fr] lg:pb-32 lg:pt-24">
            <div className="hero-in">
              <h1 className="font-display text-[clamp(2.75rem,5.6vw,4.75rem)] leading-[1] tracking-[-0.015em] text-foreground text-balance">
                Everything you create.
                <br />
                <em className="text-accent-brand">One workspace.</em>
              </h1>
              <p className="mt-7 max-w-xl text-[17px] leading-relaxed text-text-muted">
                CreatorOS is where you plan your content, write scripts and chat with AI, generate
                images and thumbnails, and keep every file and project together — one workspace
                instead of five separate tools.
              </p>
              <div className="mt-10 flex flex-wrap items-center gap-5">
                <Button asChild size="lg" className="cta h-11 rounded-full px-7 text-[15px]">
                  <Link to="/signup">
                    Get Started <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <a
                  href="#how-it-works"
                  className="text-[14px] text-text-muted transition-colors hover:text-foreground"
                >
                  See how it works
                </a>
              </div>
            </div>
            <HeroArt />
          </section>

          {/* What is CreatorOS */}
          <section id="about" className="border-t border-border-subtle py-20 sm:py-28">
            <h2 className="sr-only">About</h2>
            <Reveal>
              <p className="max-w-3xl text-[clamp(1.375rem,2.6vw,1.875rem)] leading-[1.4] tracking-[-0.01em] text-foreground text-pretty">
                CreatorOS is a workspace built for people who make content for a living — planning
                what to publish, writing and generating it with AI, and keeping every file and
                project organised, without stitching together a dozen separate apps.
              </p>
            </Reveal>
          </section>

          {/* How it works */}
          <section id="how-it-works" className="border-t border-border-subtle py-20 sm:py-28">
            <Reveal>
              <h2 className="font-display text-[clamp(2rem,4vw,3rem)] leading-[1.05] tracking-[-0.01em] text-foreground">
                How it works
              </h2>
              <ol className="mt-12 grid gap-8 sm:grid-cols-5 sm:gap-4">
                {steps.map((step, i) => (
                  <li
                    key={step.label}
                    data-stagger=""
                    style={{ "--i": i } as React.CSSProperties}
                    className="relative pl-14 before:absolute before:left-5 before:top-11 before:h-[calc(100%+0.5rem)] before:w-px before:bg-border last:before:hidden sm:pl-0 sm:pt-14 sm:before:left-12 sm:before:top-5 sm:before:h-px sm:before:w-[calc(100%-2rem)]"
                  >
                    <span className="absolute left-0 top-0 grid size-10 place-items-center rounded-full border border-border bg-surface">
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
          <section className="border-t border-border-subtle py-20 sm:py-28">
            <Reveal className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
              <h2 className="self-start font-display text-[clamp(2rem,4vw,3rem)] leading-[1.05] tracking-[-0.01em] text-foreground text-balance lg:sticky lg:top-24">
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
          <section className="border-t border-border-subtle py-20 sm:py-28">
            <Reveal>
              <h2 className="font-display text-[clamp(2rem,4vw,3rem)] leading-[1.05] tracking-[-0.01em] text-foreground">
                Why one workspace
              </h2>
              <p className="mt-6 max-w-2xl text-[18px] leading-relaxed text-text-muted">
                Switching tools breaks momentum. CreatorOS keeps planning, AI generation and your
                files in the same place, so a script you draft in the morning is right there when
                you build the thumbnail for it in the afternoon.
              </p>
              <ul className="mt-8 flex flex-wrap gap-2.5">
                {valueProps.map((v, i) => (
                  <li
                    key={v}
                    data-stagger=""
                    style={{ "--i": i } as React.CSSProperties}
                    className="rounded-full border border-border bg-surface px-4 py-2 text-[13px] text-text-muted"
                  >
                    {v}
                  </li>
                ))}
              </ul>
            </Reveal>
          </section>

          {/* Final CTA */}
          <section className="border-t border-border-subtle py-24 text-center sm:py-32">
            <Reveal>
              {/* Peak-end: the page closes on the happy trio, not on a footer. */}
              <div aria-hidden="true" className="mb-8 flex justify-center gap-4">
                <Mascot kind="scribe" mood="done" className="mascot-wrap size-16" />
                <Mascot kind="lens" mood="done" className="mascot-wrap size-16" />
                <Mascot kind="planner" mood="done" className="mascot-wrap size-16" />
              </div>
              <h2 className="mx-auto max-w-2xl font-display text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.04] tracking-[-0.015em] text-foreground text-balance">
                Create your next piece of content in{" "}
                <em className="text-accent-brand">one workspace.</em>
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

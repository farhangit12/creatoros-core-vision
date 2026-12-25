import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  GalleryThumbnails,
  FileText,
  Image as ImageIcon,
  MessagesSquare,
} from "lucide-react";
import { PublicNav } from "@/components/public/public-nav";
import { PublicFooter } from "@/components/public/public-footer";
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
    links: canonicalLinks("/"),
  }),
  component: Landing,
});

const tools = [
  {
    label: "AI Chat",
    to: "/chat",
    icon: MessagesSquare,
    body: "A conversational workspace for ideation, rewriting and research.",
  },
  {
    label: "Script Studio",
    to: "/script-studio",
    icon: FileText,
    body: "Draft, structure and refine long-form scripts with AI assistance.",
  },
  {
    label: "Image Studio",
    to: "/image-studio",
    icon: ImageIcon,
    body: "Generate and iterate on brand-consistent imagery and assets.",
  },
  {
    label: "Thumbnail Studio",
    to: "/thumbnail-studio",
    icon: GalleryThumbnails,
    body: "Compose click-worthy thumbnails from layout presets and prompts.",
  },
] as const;

const steps = [
  { label: "Plan", body: "Map ideas to your content calendar." },
  { label: "Create", body: "Write and generate with AI." },
  { label: "Organise", body: "Keep files and projects together." },
];

/** Moves the hero layers in browsers without CSS scroll timelines. */
function followScroll(scene: HTMLElement | null) {
  if (!scene || CSS.supports("animation-timeline: scroll()")) return;
  const update = () => {
    const room = document.documentElement.scrollHeight - innerHeight;
    scene.style.setProperty("--scrolled", String(room > 0 ? scrollY / room : 0));
  };
  addEventListener("scroll", update, { passive: true });
  update();
  return () => removeEventListener("scroll", update);
}

function Landing() {
  return (
    <div className="soft peak overflow-x-clip">
      <div className="scene" aria-hidden="true" ref={followScroll}>
        <i className="scene-sky" />
        <i className="scene-ground" />
        <i className="scene-shade" />
        <i className="scene-cloud" />
        <i className="scene-cloud scene-cloud-b" />
      </div>
      <div className="flex min-h-[max(100svh,640px)] flex-col">
        <PublicNav />
        <section className="peak-copy mx-auto flex max-w-[900px] flex-col items-center px-5 pt-[clamp(1.75rem,8svh,6rem)] text-center">
          <h1 className="text-[min(2.25rem,9.3vw)] font-medium leading-[1.02] tracking-[-0.038em] text-foreground md:text-[clamp(2.6rem,min(5.4vw,9.5svh),4.9rem)]">
            Everything you create.
            <br />
            <em className="font-display text-[1.1em] tracking-[-0.015em]">One workspace.</em>
          </h1>
          <p className="mt-5 max-w-[600px] text-[15px] leading-relaxed text-foreground text-pretty sm:text-[17px]">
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
      <main
        id="how-it-works"
        className="mx-auto w-full max-w-[1120px] scroll-mt-6 px-4 pb-6 sm:px-8"
      >
        <section id="about" className="paper sheet rounded-[28px] p-6 sm:p-10">
          <Reveal>
            <h2 className="max-w-xl text-[clamp(1.75rem,3.6vw,2.6rem)] font-medium leading-[1.08] tracking-[-0.032em] text-foreground text-balance">
              From idea to published, without switching tools
            </h2>
            <ol className="mt-8 grid gap-5 sm:grid-cols-3 sm:gap-8">
              {steps.map((step, i) => (
                <li
                  key={step.label}
                  data-stagger=""
                  style={{ "--i": i } as React.CSSProperties}
                  className="border-t border-border pt-4"
                >
                  <h3 className="text-[17px] font-medium text-foreground">{step.label}</h3>
                  <p className="mt-1 text-[15px] leading-relaxed text-text-muted">{step.body}</p>
                </li>
              ))}
            </ol>
            <ul className="mt-10 grid gap-3 sm:grid-cols-2">
              {tools.map((t, i) => (
                <li key={t.to} data-stagger="" style={{ "--i": i + 3 } as React.CSSProperties}>
                  <Link
                    to={t.to}
                    className="flex h-full gap-4 rounded-2xl bg-surface p-5 transition-colors hover:bg-surface-3"
                  >
                    <t.icon
                      className="mt-0.5 size-5 shrink-0 text-accent-brand"
                      aria-hidden="true"
                    />
                    <span>
                      <span className="block text-[16px] font-medium text-foreground">
                        {t.label}
                      </span>
                      <span className="mt-1 block text-[14px] leading-relaxed text-text-muted">
                        {t.body}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Button asChild size="lg" className="cta mt-8 h-12 rounded-full px-7 text-[15px]">
              <Link to="/signup">
                Get Started <ArrowRight className="size-4" />
              </Link>
            </Button>
          </Reveal>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CalendarRange,
  FileText,
  FolderPlus,
  GalleryThumbnails,
  Image as ImageIcon,
  MessagesSquare,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { useSession } from "@/lib/auth-client";
import type { Brief } from "@/lib/brief";

export const Route = createFileRoute("/_app/dashboard")({
  head: () => ({
    meta: [
      { title: "Home — CreatorOS AI" },
      { name: "description", content: "Say what you want to make and CreatorOS opens it." },
      { property: "og:title", content: "Home — CreatorOS AI" },
      {
        property: "og:description",
        content: "Your creative operating system, ready when you are.",
      },
    ],
  }),
  component: HomePage,
});

type Shortcut = { label: string; icon: LucideIcon; to: string; brief?: Brief };
const shortcuts: readonly Shortcut[] = [
  { label: "Create project", icon: FolderPlus, to: "/projects" },
  { label: "Upload file", icon: Upload, to: "/files" },
  { label: "Start a draft", icon: FileText, to: "/script-studio" },
  {
    label: "Script: 3 mistakes beginners make",
    icon: FileText,
    to: "/script-studio",
    brief: { topic: "3 mistakes beginners make" },
  },
  {
    label: "Thumbnail: before and after",
    icon: GalleryThumbnails,
    to: "/thumbnail-studio",
    brief: { topic: "Before and after", platform: "youtube" },
  },
  {
    label: "Image: a desk at sunrise",
    icon: ImageIcon,
    to: "/image-studio",
    brief: { topic: "A tidy desk by a window at sunrise, soft light" },
  },
  { label: "Plan content", icon: CalendarRange, to: "/content-planner" },
  { label: "Start an AI chat", icon: MessagesSquare, to: "/chat" },
];

/** Slow running row of shortcuts. It stops under the pointer, while a finger is on it, and on focus. */
function Belt() {
  return (
    <div className="belt mx-auto w-full max-w-[760px] py-1">
      <div>
        {[false, true].map((copy) => (
          // The second copy only fills the loop: hidden from keyboards and screen readers.
          <ul key={String(copy)} inert={copy} className="flex shrink-0 gap-2 pr-2">
            {shortcuts.map((s) => (
              <li key={s.label}>
                <Link
                  to={s.to}
                  {...(s.brief ? { state: { brief: s.brief } } : {})}
                  className="flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-surface px-4 text-[14px] text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-surface-3"
                >
                  <s.icon className="size-4 text-accent-brand" aria-hidden="true" />
                  {s.label}
                </Link>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </div>
  );
}

/** Only a greeting and shortcuts. The command bar sits in the gap between them (see `home-bar`). */
function HomePage() {
  const { data: session } = useSession();
  const firstName = session?.user.name?.trim().split(/\s+/)[0];
  return (
    <div className="flex flex-1 flex-col">
      <div className="home-top flex flex-col items-center justify-end text-center">
        <h1 className="text-[clamp(2.1rem,5vw,3.75rem)] font-medium leading-[1.05] tracking-[-0.04em] text-foreground text-balance">
          Good to see you{firstName ? `, ${firstName}` : ""}.
        </h1>
        <p className="mt-3 text-[17px] text-text-muted sm:text-[19px]">
          What are you making today?
        </p>
      </div>
      <Belt />
    </div>
  );
}

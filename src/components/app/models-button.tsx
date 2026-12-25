import { Link } from "@tanstack/react-router";
import { ChevronDown, Image as ImageIcon, MessagesSquare } from "lucide-react";
import { StatusPill } from "@/components/app/studio-kit";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { IMAGE_MODEL, TEXT_MODEL } from "@/lib/ai/models";

const inUse = [
  { icon: MessagesSquare, name: TEXT_MODEL.name, work: "Chat and scripts" },
  { icon: ImageIcon, name: IMAGE_MODEL.name, work: "Images and thumbnails" },
];

/** Under the command bar on Home: which AI does the work today, and what is planned. */
export function ModelsButton() {
  return (
    <Popover>
      <PopoverTrigger className="pointer-events-auto flex h-11 cursor-pointer items-center gap-1.5 self-start rounded-full bg-black/45 px-5 text-[14px] font-medium text-white transition-colors hover:bg-black/60 data-[state=open]:bg-black/60">
        Free models <ChevronDown className="size-4" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={8}
        aria-label="AI models"
        className="max-h-[var(--radix-popover-content-available-height)] w-[320px] overflow-y-auto p-5"
      >
        <h2 className="text-[14px] font-medium text-foreground">In use now</h2>
        <ul className="mt-3 space-y-3">
          {inUse.map((m) => (
            <li key={m.name} className="flex items-center gap-3">
              <m.icon className="size-[18px] shrink-0 text-text-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] text-foreground">{m.name}</span>
                <span className="block text-[13px] text-text-muted">{m.work}</span>
              </span>
              <span className="text-[13px] text-text-muted">Free</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[14px] font-medium text-foreground">Premium models</h2>
            <StatusPill>Coming soon</StatusPill>
          </div>
          <p className="mt-2 text-[13px] leading-relaxed text-text-muted">
            Stronger models for chat, scripts and pictures are planned for paid plans.
          </p>
          <Button asChild variant="outline" className="mt-4 w-full">
            <Link to="/billing">See plans</Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

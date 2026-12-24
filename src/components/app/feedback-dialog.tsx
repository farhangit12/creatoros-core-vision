import { useState, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { toast } from "sonner";
import { MessageSquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { submitFeedback } from "@/lib/server/feedback";

/** Opened from the top bar, or by another button passed as `children` (Billing: pre-order). */
export function FeedbackDialog({
  children,
  title = "Send feedback",
  description = "Found a bug or have an idea? This goes straight to the team.",
  startWith = "",
  send = "Send",
  sent = "Thanks, your message was sent.",
}: {
  children?: (open: () => void) => ReactNode;
  title?: string;
  description?: string;
  startWith?: string;
  send?: string;
  sent?: string;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(startWith);
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  const mutation = useMutation({
    mutationFn: () => submitFeedback({ data: { message, route: pathname } }),
    onSuccess: () => {
      toast.success(sent);
      setMessage(startWith);
      setOpen(false);
    },
    onError: (error: Error) => {
      toast.error(error.message || "Couldn't send your message. Try again in a moment.");
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children ? (
        children(() => setOpen(true))
      ) : (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Send feedback"
          className="grid size-11 shrink-0 place-items-center rounded-full text-text-muted transition-colors hover:bg-surface-2 hover:text-foreground"
          onClick={() => setOpen(true)}
        >
          <MessageSquarePlus className="size-[19px]" strokeWidth={1.7} />
        </Button>
      )}
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <Textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          aria-label="Your message"
          placeholder="What happened, or what would help?"
          rows={5}
          maxLength={4000}
          autoFocus
        />
        <DialogFooter>
          <Button
            type="button"
            disabled={!message.trim() || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Sending…" : send}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

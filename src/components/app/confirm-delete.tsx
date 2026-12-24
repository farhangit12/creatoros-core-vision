import { useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { buttonVariants } from "@/components/ui/button";

export interface DeleteRequest {
  title: string;
  description: string;
  onConfirm: () => void;
}

/** The control that opened the dialog. For a menu item, that is the menu's own button. */
function openerOf(active: Element | null) {
  const menuButtonId = active?.closest('[role="menu"]')?.getAttribute("aria-labelledby");
  return menuButtonId ? document.getElementById(menuButtonId) : (active as HTMLElement | null);
}

/** Asks before something is deleted for good. Open while `request` is set. */
export function ConfirmDelete({
  request,
  onClose,
}: {
  request: DeleteRequest | null;
  onClose: () => void;
}) {
  // Keeps the words on screen while the dialog fades out.
  const [shown, setShown] = useState(request);
  if (request && request !== shown) setShown(request);
  const opener = useRef<HTMLElement | null>(null);

  return (
    <AlertDialog open={!!request} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent
        onOpenAutoFocus={() => {
          opener.current = openerOf(document.activeElement);
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">{shown?.title}</AlertDialogTitle>
          <AlertDialogDescription>{shown?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className={buttonVariants({ variant: "destructive" })}
            onClick={() => request?.onConfirm()}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

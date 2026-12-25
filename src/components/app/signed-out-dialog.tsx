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

/** Shown when the session has ended. Signing in again comes back to the same page. */
export function SignedOutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const signIn = () => {
    const here = window.location.pathname + window.location.search;
    // A full load, so nothing of the old session stays in memory.
    window.location.assign(`/login?next=${encodeURIComponent(here)}`);
  };
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>You've been signed out</AlertDialogTitle>
          <AlertDialogDescription>
            Sign in again and you'll come straight back to this page. What you typed in Chat or a
            studio is kept on this device.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not now</AlertDialogCancel>
          <AlertDialogAction onClick={signIn}>Sign in again</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

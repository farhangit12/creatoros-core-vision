import { useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { authClient } from "@/lib/auth-client";
import { clearDrafts } from "@/lib/drafts";
import { useHasPassword } from "@/lib/use-has-password";

export function DeleteAccountDialog() {
  const hasPassword = useHasPassword();
  // Without a password, the server only accepts a recent sign-in as proof.
  const [signInFirst, setSignInFirst] = useState(false);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const confirmed = confirmText.trim().toUpperCase() === "DELETE";

  const reset = () => {
    setPassword("");
    setConfirmText("");
    setError(null);
    setSignInFirst(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (hasPassword && !password) {
      setError("Enter your current password to confirm.");
      return;
    }
    if (!confirmed) {
      setError('Type "DELETE" to confirm.');
      return;
    }
    setSubmitting(true);
    const { error: deleteError } = await authClient.deleteUser(hasPassword ? { password } : {});
    setSubmitting(false);
    if (deleteError?.code === "SESSION_EXPIRED") {
      setSignInFirst(true);
      return;
    }
    if (deleteError) {
      setError(deleteError.message ?? "Couldn't delete your account. Try again.");
      return;
    }
    clearDrafts();
    window.location.assign("/login");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="border-danger/30 text-danger hover:bg-danger/10 hover:text-danger"
        >
          Delete
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Delete your account</DialogTitle>
          <DialogDescription>
            This permanently removes your account, projects, files, generations and every other
            record tied to it. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        {signInFirst ? (
          <div className="space-y-4">
            <p className="text-[14px] leading-relaxed text-foreground">
              To be sure it's you, sign in with Google once more. You'll come back here to finish.
            </p>
            <GoogleAuthButton next="/settings?section=Account" />
          </div>
        ) : (
          <form className="space-y-4" onSubmit={submit} noValidate>
            {error ? (
              <div
                role="alert"
                className="flex gap-2.5 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-[13px] leading-relaxed text-foreground"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-danger" />
                <span>{error}</span>
              </div>
            ) : null}
            {hasPassword ? (
              <div className="space-y-2">
                <Label htmlFor="delete-password">Current password</Label>
                <Input
                  id="delete-password"
                  type="password"
                  autoComplete="current-password"
                  className="h-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            ) : null}
            <div className="space-y-2">
              <Label htmlFor="delete-confirm">
                Type <span className="font-mono">DELETE</span> to confirm
              </Label>
              <Input
                id="delete-confirm"
                className="h-10"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  submitting ||
                  !confirmed ||
                  hasPassword === undefined ||
                  (hasPassword && !password)
                }
              >
                {submitting ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" /> Deleting…
                  </>
                ) : (
                  "Delete my account"
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

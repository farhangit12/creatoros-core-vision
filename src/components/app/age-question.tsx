import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BrandLockup } from "@/components/brand/logo";
import { DeleteAccountDialog } from "@/components/app/delete-account-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { authClient } from "@/lib/auth-client";
import { clearDrafts } from "@/lib/drafts";
import { answerAge } from "@/lib/server/age";
import { rememberUser, type SessionUser } from "@/lib/session";

const MONTHS = Array.from({ length: 12 }, (_, month) =>
  new Date(2000, month, 1).toLocaleString("en", { month: "long" }),
);

/**
 * Shown once instead of the app. It doesn't say which age is needed or start at one, because that would tell
 * people what to answer (FTC advice on age questions).
 */
export default function AgeQuestion({ user }: { user: SessionUser }) {
  const router = useRouter();
  const answerAgeFn = useServerFn(answerAge);
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [askIndia, setAskIndia] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const tooYoung = user.age === "too-young";

  const submit = async (inIndia?: boolean) => {
    const thisYear = new Date().getFullYear();
    if (!month || !/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > thisYear) {
      setError("Choose a month and enter a year with four digits, such as 1990.");
      return;
    }
    setError("");
    setSaving(true);
    try {
      const { answer } = await answerAgeFn({
        data: { month: Number(month), year: Number(year), inIndia },
      });
      if (!answer) {
        setAskIndia(true);
        return;
      }
      rememberUser({ ...user, age: answer });
      await router.invalidate();
    } catch {
      setError("That didn't save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const signOut = async () => {
    await authClient.signOut();
    clearDrafts();
    window.location.assign("/login");
  };

  const title = tooYoung
    ? "You can't use CreatorOS AI yet"
    : askIndia
      ? "Do you live in India?"
      : "When were you born?";
  return (
    <div className="soft horizon min-h-screen">
      <main className="relative z-10 mx-auto flex min-h-screen w-full max-w-[420px] flex-col justify-center px-5 py-12">
        <div className="mb-8 flex justify-center">
          <BrandLockup />
        </div>
        <div className="paper sheet rounded-[28px] p-7 sm:p-9">
          <h1 className="text-[28px] font-medium leading-[1.1] tracking-[-0.03em] text-foreground">
            {title}
          </h1>
          <p className="mt-2.5 text-[14px] leading-relaxed text-text-muted">
            {tooYoung ? (
              <>
                You need to be 16, or 18 if you live in India. We kept this answer, but not your
                date of birth. If it was a mistake, or you are old enough now, write to us at the
                address on the{" "}
                <a href="/help" className="text-accent-brand hover:underline">
                  Help page
                </a>
                .
              </>
            ) : askIndia ? (
              "The rules are different there."
            ) : (
              "We ask everyone once. We use the date to check the rules for your age, and don't keep it."
            )}
          </p>
          {tooYoung ? (
            <div className="mt-7 flex items-center justify-between gap-3">
              <p className="text-[14px] text-foreground">Delete this account</p>
              <DeleteAccountDialog />
            </div>
          ) : askIndia ? (
            <div className="mt-7 grid grid-cols-2 gap-3">
              <Button variant="outline" disabled={saving} onClick={() => submit(true)}>
                Yes
              </Button>
              <Button variant="outline" disabled={saving} onClick={() => submit(false)}>
                No
              </Button>
            </div>
          ) : (
            <form
              className="mt-7 space-y-5"
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void submit();
              }}
            >
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="birth-month">Month</Label>
                  <Select value={month} onValueChange={setMonth}>
                    <SelectTrigger id="birth-month">
                      <SelectValue placeholder="Choose" />
                    </SelectTrigger>
                    <SelectContent>
                      {MONTHS.map((name, i) => (
                        <SelectItem key={name} value={String(i + 1)}>
                          {name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="birth-year">Year</Label>
                  <Input
                    id="birth-year"
                    inputMode="numeric"
                    autoComplete="bday-year"
                    maxLength={4}
                    value={year}
                    onChange={(event) => setYear(event.target.value.replace(/\D/g, ""))}
                  />
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? "Checking…" : "Continue"}
              </Button>
            </form>
          )}
          {error ? (
            <p role="alert" className="mt-4 text-[13px] leading-relaxed text-danger">
              {error}
            </p>
          ) : null}
          <Button variant="ghost" className="mt-3 w-full" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </main>
    </div>
  );
}

import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertCircle, Check, CreditCard } from "lucide-react";
import { toast } from "sonner";
import { PageHeader, SectionLabel } from "@/components/app/primitives";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getCreditBalance, syncPolarStateAction } from "@/lib/server/credits";
import { authClient } from "@/lib/auth-client";
import {
  CHECKOUT_ENABLED,
  CREDIT_ESTIMATES,
  EXTRA_CREDITS,
  PLANS,
  imageCost,
  planOf,
  type PlanDefinition,
} from "@/lib/credits";
import { formatFileSize } from "@/lib/files";
import { getStorageUse } from "@/lib/server/files";
import { FeedbackDialog } from "@/components/app/feedback-dialog";
import { StatusPill } from "@/components/app/studio-kit";

export const Route = createFileRoute("/_app/billing")({
  validateSearch: (search: Record<string, unknown>): { checkout?: string } => ({
    ...(typeof search["checkout"] === "string" ? { checkout: search["checkout"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Billing — CreatorOS AI" },
      {
        name: "description",
        content: "Plan, payment method and invoice history for CreatorOS AI.",
      },
      { property: "og:title", content: "Billing — CreatorOS AI" },
      {
        property: "og:description",
        content: "Manage your CreatorOS AI subscription and invoices.",
      },
    ],
  }),
  component: BillingPage,
});

// Every number comes from PLANS, which the server enforces. Only list what the app really does.
const plans = [
  {
    ...PLANS.free,
    tagline: "Everything you need to start.",
    features: [
      "AI Chat with file attachments",
      "Agents and all studios",
      "Projects, planner, files and knowledge base",
      "Quick drafts and full-size pictures",
    ],
  },
  {
    ...PLANS.pro,
    tagline: "For creators who publish every week.",
    features: [
      "Everything in Free",
      "Start pictures from your own photo",
      "Three script versions at once",
      "AI upscale and background removal",
    ],
  },
  {
    ...PLANS.scale,
    tagline: "For daily publishing without counting credits.",
    features: [
      "Everything in Pro",
      "No monthly credit limit",
      "Twice the pictures at once",
      "Five times the file storage",
      "The last to pause on a busy day",
    ],
  },
];

const repliesFor = (credits: number) =>
  Math.floor(credits / CREDIT_ESTIMATES.chat.typical).toLocaleString("en-US");
const imagesFor = (credits: number) =>
  Math.floor(
    credits /
      imageCost({ kind: "image", aspectRatio: "1:1", hasReference: false, count: 1 }).typical,
  ).toLocaleString("en-US");

const perPlan = (value: (plan: PlanDefinition) => string) => ({
  free: value(PLANS.free),
  pro: value(PLANS.pro),
  scale: value(PLANS.scale),
});
const PAID_ONLY = { free: "No", pro: "Yes", scale: "Yes" };

const comparisonRows = [
  {
    feature: "Credits a month",
    ...perPlan((p) => p.monthlyCredits?.toLocaleString("en-US") ?? "Unlimited"),
  },
  {
    feature: "Credits a day, at most",
    ...perPlan(
      (p) =>
        `${p.dailyCredits.toLocaleString("en-US")}${p.monthlyCredits === null ? " (fair use)" : ""}`,
    ),
  },
  { feature: "Images at once", ...perPlan((p) => String(p.imagesAtOnce)) },
  { feature: "Thumbnails at once", ...perPlan((p) => String(p.thumbnailsAtOnce)) },
  { feature: "File storage", ...perPlan((p) => formatFileSize(p.storageBytes)) },
  {
    feature: CHECKOUT_ENABLED ? "Extra credits" : "Extra credits (coming soon)",
    free: "No",
    pro: `$${EXTRA_CREDITS.priceUsd} for ${EXTRA_CREDITS.credits.toLocaleString("en-US")}`,
    scale: `$${EXTRA_CREDITS.priceUsd} for ${EXTRA_CREDITS.credits.toLocaleString("en-US")}, past fair use`,
  },
  { feature: "Files in chat", free: "Yes", pro: "Yes", scale: "Yes" },
  { feature: "Your photo as a starting point", ...PAID_ONLY },
  { feature: "Three script versions at once", ...PAID_ONLY },
  { feature: "Upscale and background removal", ...PAID_ONLY },
  {
    feature: "Pauses when the shared daily AI is",
    ...perPlan((p) => `${Math.round(p.sharedPoolStop * 100)}% used`),
  },
];

async function startCheckout(slug: "pro" | "scale" | "extra") {
  try {
    await authClient.checkout({ slug });
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Couldn't start checkout. Try again.");
  }
}

async function openBillingPortal() {
  try {
    await authClient.customer.portal();
  } catch (error) {
    toast.error(
      error instanceof Error ? error.message : "Couldn't open billing portal. Try again.",
    );
  }
}

function BillingPage() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const getCreditBalanceFn = useServerFn(getCreditBalance);
  const syncPolarStateFn = useServerFn(syncPolarStateAction);
  const { data: account } = useQuery({
    queryKey: ["credit-balance"],
    queryFn: () => getCreditBalanceFn(),
  });
  const currentPlan = account ? planOf(account.planId) : undefined;
  const getStorageUseFn = useServerFn(getStorageUse);
  const { data: storage } = useQuery({
    queryKey: ["storage-use"],
    queryFn: () => getStorageUseFn(),
  });
  const cancelsAtPeriodEnd = account?.subscriptionStatus === "canceled";
  const paymentPastDue = account?.subscriptionStatus === "past_due";

  useEffect(() => {
    if (search.checkout !== "success") return;
    syncPolarStateFn()
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: ["credit-balance"] });
        toast.success("Payment received. Your account is up to date.");
      })
      .catch(() => {
        toast.error(
          "Payment received, but we couldn't refresh your plan yet — reload in a moment.",
        );
      });
    void navigate({ to: "/billing", search: {}, replace: true, viewTransition: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.checkout]);

  return (
    <div className="space-y-8">
      <PageHeader title="Billing & Plans" description="Your plan, credits and storage." />

      <section>
        <SectionLabel>Current plan</SectionLabel>
        {paymentPastDue ? (
          <div
            role="alert"
            className="mb-4 flex items-center justify-between gap-4 rounded-3xl bg-warning/10 px-5 py-4"
          >
            <div className="flex gap-2.5">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-warning" />
              <p className="text-[13px] leading-relaxed text-foreground">
                Your last payment didn't go through. We'll keep retrying automatically, but your
                plan may be downgraded if it keeps failing — update your payment method to avoid
                losing access.
              </p>
            </div>
            <Button size="sm" variant="outline" onClick={openBillingPortal} className="shrink-0">
              Update payment method
            </Button>
          </div>
        ) : null}
        <div className="rounded-3xl bg-surface p-6">
          {account && currentPlan ? (
            <>
              <p className="text-[15px] font-medium text-foreground">{currentPlan.name} plan</p>
              {currentPlan.monthlyCredits === null ? null : (
                <Progress
                  aria-label="Credits left"
                  value={Math.min(100, (account.balance / currentPlan.monthlyCredits) * 100)}
                  className="mt-4 h-1.5"
                />
              )}
              <p className="mt-3 text-[13px] tabular-nums text-foreground">
                {currentPlan.monthlyCredits === null
                  ? "Unlimited credits, within fair use"
                  : `${account.balance.toLocaleString()} of ${currentPlan.monthlyCredits.toLocaleString()} credits left`}
              </p>
              <p className="mt-2 text-[13px] tabular-nums text-text-muted">
                Today: {account.spentToday} of {account.dailyCredits} used
                {storage
                  ? ` · Files: ${formatFileSize(storage.used)} of ${formatFileSize(storage.limit)}`
                  : ""}
              </p>
              {account.extraCredits > 0 ? (
                <p className="mt-2 text-[13px] tabular-nums text-text-muted">
                  Extra credits: {account.extraCredits.toLocaleString()}. They don't expire.
                </p>
              ) : null}
              <p className="mt-2 text-[13px] text-text-muted">
                {cancelsAtPeriodEnd
                  ? `Cancels ${new Date(account.renewsAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })} — reverts to Free`
                  : `Renews ${new Date(account.renewsAt).toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" })}`}
              </p>
              {CHECKOUT_ENABLED && account.planId !== "free" ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="mt-4"
                  onClick={() => void startCheckout("extra")}
                >
                  Buy {EXTRA_CREDITS.credits.toLocaleString("en-US")} credits for $
                  {EXTRA_CREDITS.priceUsd}
                </Button>
              ) : null}
            </>
          ) : (
            <p className="text-[14px] text-text-muted">Loading your plan…</p>
          )}
        </div>
      </section>

      <section>
        <SectionLabel>Plans</SectionLabel>
        <div className="grid gap-5 lg:grid-cols-3">
          {plans.map((p) => {
            const current = account?.planId === p.id;
            const paid = p.id !== "free";
            return (
              <div
                key={p.id}
                className={cn(
                  "flex flex-col rounded-3xl bg-surface p-6",
                  current && "shadow-[inset_0_0_0_2px_var(--accent-brand)]",
                )}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-[17px] font-medium text-foreground">{p.name}</h3>
                  {paid && !CHECKOUT_ENABLED && !current ? (
                    <StatusPill>Coming soon</StatusPill>
                  ) : null}
                </div>
                <p className="mt-1 text-[13px] text-text-muted">{p.tagline}</p>

                <p className="mt-5 text-[30px] tabular-nums leading-none tracking-[-0.03em] text-foreground">
                  ${p.monthlyPriceUsd}
                  <span className="text-[13px] font-normal text-text-muted">/month</span>
                </p>
                <p className="mt-3 text-[14px] text-foreground">
                  {p.monthlyCredits === null
                    ? "Unlimited AI use"
                    : `${p.monthlyCredits.toLocaleString("en-US")} credits a month`}
                </p>
                <p className="mt-1 text-[13px] text-text-muted">
                  {p.monthlyCredits === null
                    ? `Fair use: ${p.dailyCredits.toLocaleString("en-US")} credits a day, about ${repliesFor(p.dailyCredits)} chat replies or ${imagesFor(p.dailyCredits)} images`
                    : `About ${repliesFor(p.monthlyCredits)} chat replies or ${imagesFor(p.monthlyCredits)} images`}
                </p>

                <ul className="mt-5 flex-1 space-y-2.5">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-[13px] text-text-muted">
                      <Check className="mt-0.5 size-3.5 shrink-0 text-accent-brand" />
                      {f}
                    </li>
                  ))}
                </ul>

                <div className="mt-6">
                  {current || !paid ? (
                    <Button variant="outline" className="w-full" disabled>
                      {current ? "Current plan" : "Included for everyone"}
                    </Button>
                  ) : CHECKOUT_ENABLED && account?.polarSubscriptionId ? (
                    // A new checkout would start a second subscription next to the first.
                    <Button variant="outline" className="w-full" onClick={openBillingPortal}>
                      Change plan
                    </Button>
                  ) : CHECKOUT_ENABLED ? (
                    <Button
                      className="w-full"
                      onClick={() => void startCheckout(p.id === "pro" ? "pro" : "scale")}
                    >
                      Upgrade to {p.name}
                    </Button>
                  ) : (
                    <FeedbackDialog
                      title={`Pre-order ${p.name}`}
                      description="Payments aren't open yet, so you pay nothing now. Tell our team you want in and we'll write to your account email when the plan opens."
                      startWith={`I'd like to pre-order the ${p.name} plan.`}
                      send="Send pre-order"
                      sent="Pre-order sent. We'll write to your account email."
                    >
                      {(open) => (
                        <Button variant="outline" className="w-full" onClick={open}>
                          Pre-order {p.name}
                        </Button>
                      )}
                    </FeedbackDialog>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <SectionLabel>Plan comparison</SectionLabel>
        <div className="overflow-hidden rounded-3xl bg-surface">
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Plan comparison">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-border-subtle text-text-muted">
                  <th className="px-5 py-3.5 font-normal">Feature</th>
                  <th className="px-5 py-3.5 font-normal">Free</th>
                  <th className="bg-accent-tint/30 px-5 py-3.5 font-medium text-foreground">Pro</th>
                  <th className="px-5 py-3.5 font-normal">Scale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {comparisonRows.map((row) => (
                  <tr key={row.feature}>
                    <td className="px-5 py-3.5 font-medium text-foreground">{row.feature}</td>
                    <td className="px-5 py-3.5 text-text-muted">{row.free}</td>
                    <td className="bg-accent-tint/30 px-5 py-3.5 text-foreground">{row.pro}</td>
                    <td className="px-5 py-3.5 text-text-muted">{row.scale}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section>
        <SectionLabel>Billing & payment</SectionLabel>
        {account && account.planId !== "free" ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl bg-surface p-5">
            <div className="flex items-center gap-3">
              <CreditCard className="size-5 text-text-muted" />
              <div>
                <p className="text-[14px] text-foreground">
                  Payment method, invoices & cancellation
                </p>
                <p className="text-[13px] text-text-muted">
                  Manage everything through Polar's billing portal.
                </p>
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={openBillingPortal}>
              Manage billing
            </Button>
          </div>
        ) : (
          <div className="rounded-3xl bg-surface p-5">
            <p className="text-[14px] text-foreground">No payment method on file</p>
            <p className="mt-1 text-[13px] text-text-muted">
              Payment method, invoices and cancellation are managed here once you're on a paid plan.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

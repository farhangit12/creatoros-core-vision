import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Field, WireLine } from "@/components/app/studio-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { NO_PERSONALIZATION, PERSONAL_LIMITS, type Personalization } from "@/lib/personalization";
import { getPersonalization, updatePersonalization } from "@/lib/server/personalization";

const KEY = ["personalization"] as const;

/** Settings > Personalisation: what AI Chat and Script Studio should know about you. */
export function PersonalizationSection() {
  const queryClient = useQueryClient();
  const getFn = useServerFn(getPersonalization);
  const updateFn = useServerFn(updatePersonalization);
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: KEY,
    queryFn: () => getFn(),
  });
  const [form, setForm] = useState<Personalization>(NO_PERSONALIZATION);
  const loaded = data !== undefined;
  // Once: a background refetch must not overwrite what is being typed.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => data && setForm(data), [loaded]);

  const save = useMutation({
    mutationFn: () => updateFn({ data: form }),
    onSuccess: (saved) => {
      queryClient.setQueryData(KEY, saved);
      toast.success("Personalisation saved");
    },
    onError: (failure: Error) =>
      toast.error("Couldn't save your personalisation.", { description: failure.message }),
  });

  if (isLoading) {
    return (
      <div className="space-y-4 p-5">
        {Array.from({ length: 4 }, (_, i) => (
          <WireLine key={i} className="h-12 w-full" />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <p className="max-w-[52ch] text-[14px] text-text-muted">
          {error instanceof Error ? error.message : "Couldn't load your personalisation."}
        </p>
        <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>
          {isFetching ? "Trying…" : "Try again"}
        </Button>
      </div>
    );
  }

  const bind = (key: keyof typeof PERSONAL_LIMITS) => ({
    value: form[key],
    maxLength: PERSONAL_LIMITS[key],
    disabled: !form.enabled,
    onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
  });
  return (
    <form
      className="space-y-6 p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="flex min-h-11 items-center justify-between gap-6">
        <div>
          <h2 className="text-[15px] font-medium text-foreground">Personalise the AI</h2>
          <p className="mt-0.5 text-[13px] text-text-muted">
            AI Chat and Script Studio use this every time, so you don't repeat yourself.
          </p>
        </div>
        <Switch
          aria-label="Personalise the AI"
          checked={form.enabled}
          onCheckedChange={(enabled) => setForm({ ...form, enabled })}
        />
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label="What should the AI call you?">
          <Input
            aria-label="What should the AI call you?"
            placeholder="e.g. Sam"
            {...bind("callMe")}
          />
        </Field>
        <Field label="What do you make?">
          <Input
            aria-label="What do you make?"
            placeholder="e.g. Budget travel videos on YouTube"
            {...bind("work")}
          />
        </Field>
      </div>
      <Field label="Who is it for?">
        <Textarea
          aria-label="Who is it for?"
          rows={2}
          placeholder="e.g. Students planning their first trip abroad"
          {...bind("audience")}
        />
      </Field>
      <Field
        label="How should the AI answer?"
        hint={`${form.instructions.length} of ${PERSONAL_LIMITS.instructions} characters`}
      >
        <Textarea
          aria-label="How should the AI answer?"
          rows={5}
          placeholder="e.g. Short sentences. No hashtags. Always give me three title ideas."
          {...bind("instructions")}
        />
      </Field>
      <div className="flex justify-end">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save personalisation"}
        </Button>
      </div>
    </form>
  );
}

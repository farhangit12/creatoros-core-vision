import { useEffect, useMemo, useState } from "react";
import { finishStudioRequest } from "@/lib/studio-request";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  Download,
  RefreshCw,
  PencilLine,
  ArrowRightLeft,
  Maximize2,
  Minimize2,
  Rows3,
  SlidersHorizontal,
} from "lucide-react";
import { PagePanel, PagePanelButton } from "@/components/app/page-panel";
import { SectionLabel } from "@/components/app/primitives";
import {
  ChipGroup,
  Composer,
  CostHint,
  Field,
  GeneratingState,
  OptionCard,
  MoreOptions,
  PlatformPicker,
  PlatformTips,
  RecentWork,
  usePlatform,
} from "@/components/app/studio-kit";
import { tones, languages } from "@/lib/creator-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { generateScriptAction, rewriteScriptAction } from "@/lib/server/ai/script-studio";
import { getGeneration } from "@/lib/server/ai/history";
import { getUserSettings } from "@/lib/server/settings";
import { getCreditBalance } from "@/lib/server/credits";
import {
  formatEstimate,
  scriptGenerateCost,
  scriptRewriteCost,
  type CreditEstimate,
  type PlanId,
  type ScriptQuality,
} from "@/lib/credits";
import { noteBackupModel } from "@/lib/backup-model";
import { hasFeature } from "@/lib/plan-features";
import { nearestDuration } from "@/lib/brief";
import { useBrief, useOpensWithOther } from "@/components/app/use-brief";
import { PaidFeature } from "@/components/app/paid-feature-gate";
import { useDraft } from "@/components/app/use-draft";
import { platforms, startingDuration, type PlatformId } from "@/lib/creator-data";

const SETTINGS_QUERY_KEY = ["user-settings"] as const;
import type { ScriptOption } from "@/lib/ai/types";

export const Route = createFileRoute("/_app/script-studio")({
  validateSearch: (search: Record<string, unknown>): { reedit?: string } => ({
    ...(typeof search["reedit"] === "string" ? { reedit: search["reedit"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Script Studio — CreatorOS AI" },
      {
        name: "description",
        content:
          "Draft, structure and refine long-form scripts with an editor built for spoken words.",
      },
      { property: "og:title", content: "Script Studio — CreatorOS AI" },
      {
        property: "og:description",
        content:
          "Draft, structure and refine long-form scripts with an editor built for spoken words.",
      },
    ],
  }),
  component: ScriptStudioPage,
});

type Section = { id: string; label: string; text: string };
type ScriptDraft = {
  topic: string;
  audience: string;
  platformId: PlatformId;
  contentType: string;
  duration: string;
  language: string;
  title: string;
  scriptOptions: ScriptOption[];
  selectedOption: string | null;
  sections: Section[];
};

const aiActions = [
  { key: "rewrite", label: "Rewrite", icon: RefreshCw },
  { key: "expand", label: "Expand", icon: Maximize2 },
  { key: "shorten", label: "Shorten", icon: Minimize2 },
  { key: "improve", label: "Improve", icon: PencilLine },
  {
    key: "continue",
    label: "Continue",
    icon: ArrowRightLeft,
  },
];

function ScriptStudioPage() {
  const queryClient = useQueryClient();
  const { id: platformId, setId: setPlatformId, platform } = usePlatform("youtube");
  const [waiting, setWaiting] = useState(false);
  const [title, setTitle] = useState("");

  const [topic, setTopic] = useState("");
  const [contentType, setContentType] = useState<string>(platform.contentTypes[0] ?? "");
  const [duration, setDuration] = useState<string>(
    startingDuration(platform, platform.contentTypes[0] ?? ""),
  );
  const [audience, setAudience] = useState("");
  const [tone, setTone] = useState<string>(tones[0] ?? "");
  const [language, setLanguage] = useState<string>(languages[0] ?? "");

  const getUserSettingsFn = useServerFn(getUserSettings);
  const { data: settings } = useQuery({
    queryKey: SETTINGS_QUERY_KEY,
    queryFn: () => getUserSettingsFn(),
  });

  const getCreditBalanceFn = useServerFn(getCreditBalance);
  const { data: creditAccount } = useQuery({
    queryKey: ["credit-balance"],
    queryFn: () => getCreditBalanceFn(),
  });
  const planId = (creditAccount?.planId as PlanId | undefined) ?? "free";
  const canMultiOption = hasFeature(planId, "script.multiOption");
  useEffect(() => {
    if (settings?.defaultAiTone && tones.includes(settings.defaultAiTone)) {
      setTone(settings.defaultAiTone);
    }
    // Only when the record changes: a background refetch must not overwrite what the user is typing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.userId]);
  const [creativity, setCreativity] = useState([55]);
  const [multiOption, setMultiOption] = useState(true);
  const [quality, setQuality] = useState<ScriptQuality>("fast");
  const effectiveMultiOption = multiOption && canMultiOption;

  const [scriptOptions, setScriptOptions] = useState<ScriptOption[]>([]);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [sections, setSections] = useState<Section[]>([]);
  const [processingAction, setProcessingAction] = useState<string | null>(null);
  const [tonePickerOpen, setTonePickerOpen] = useState(false);

  const generateScriptFn = useServerFn(generateScriptAction);
  const rewriteScriptFn = useServerFn(rewriteScriptAction);

  const navigate = useNavigate();
  const search = Route.useSearch();
  const opensWithOther = useOpensWithOther();
  const getGenerationFn = useServerFn(getGeneration);

  useEffect(() => {
    if (!search.reedit) return;
    getGenerationFn({ data: { generationId: search.reedit } })
      .then((gen) => {
        const input = gen.input as {
          topic?: string;
          platform?: string;
          contentType?: string;
          duration?: string;
          tone?: string;
          language?: string;
          creativity?: number;
          multiOption?: boolean;
          quality?: ScriptQuality;
          audience?: string;
        } | null;
        if (input) {
          setTopic(input.topic ?? "");
          const matchedPlatform = platforms.find((p) => p.label === input.platform);
          if (matchedPlatform) setPlatformId(matchedPlatform.id);
          if (input.contentType) setContentType(input.contentType);
          if (input.duration) setDuration(input.duration);
          if (input.tone) setTone(input.tone);
          if (input.language) setLanguage(input.language);
          if (typeof input.creativity === "number")
            setCreativity([Math.round(input.creativity * 100)]);
          if (typeof input.multiOption === "boolean") setMultiOption(input.multiOption);
          setQuality(input.quality ?? "fast");
          setAudience(input.audience ?? "");
        }
        const options = (gen.output as ScriptOption[] | null) ?? [];
        setScriptOptions(options);
        setHasGenerated(options.length > 0);
        if (options[0]) {
          setSelectedOption(options[0].key);
          setSections(options[0].sections);
        } else {
          setSelectedOption(null);
          setSections([]);
        }
        toast.success("Reopened your original generation.");
      })
      .catch(() => toast.error("Couldn't load that creation."));
    void navigate({ to: "/script-studio", search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.reedit]);

  const handlePlatformChange = (id: typeof platformId) => {
    setPlatformId(id);
    const next = platforms.find((p) => p.id === id) ?? platform;
    const type = next.contentTypes[0] ?? "";
    setContentType(type);
    setDuration(startingDuration(next, type));
  };

  // What you typed, and the script itself with your edits.
  useDraft<ScriptDraft>(
    "script",
    topic.trim() || audience.trim() || sections.length > 0
      ? {
          topic,
          audience,
          platformId,
          contentType,
          duration,
          language,
          title,
          scriptOptions,
          selectedOption,
          sections,
        }
      : null,
    (kept) => {
      setTopic(kept.topic);
      setAudience(kept.audience);
      setPlatformId(kept.platformId);
      setContentType(kept.contentType);
      setDuration(kept.duration);
      setLanguage(kept.language);
      setTitle(kept.title);
      setScriptOptions(kept.scriptOptions);
      setHasGenerated(kept.scriptOptions.length > 0);
      setSelectedOption(kept.selectedOption);
      setSections(kept.sections);
    },
    opensWithOther,
  );

  const startNew = () => {
    setTopic("");
    setTitle("");
    setScriptOptions([]);
    setHasGenerated(false);
    setSelectedOption(null);
    setSections([]);
  };

  useBrief("/script-studio", (brief) => {
    const next = platforms.find((p) => p.id === brief.platform) ?? platform;
    if (brief.platform) handlePlatformChange(brief.platform);
    setTopic(brief.topic);
    if (brief.tone) setTone(brief.tone);
    if (brief.length) setDuration(nearestDuration(next.durations, brief.length) ?? duration);
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      finishStudioRequest(
        generateScriptFn({
          data: {
            topic,
            platform: platform.label,
            contentType,
            duration,
            tone,
            language,
            creativity: creativity[0]! / 100,
            multiOption: effectiveMultiOption,
            quality,
            ...(audience.trim() ? { audience: audience.trim() } : {}),
          },
        }),
        setWaiting,
      ),
    onSuccess: (result) => {
      noteBackupModel(result.usedBackup);
      setScriptOptions(result.options);
      setHasGenerated(true);
      // One script: open it straight away. Several: let the user choose.
      const only = result.options.length === 1 ? result.options[0] : undefined;
      setSelectedOption(only?.key ?? null);
      setSections(only?.sections ?? []);
      queryClient.invalidateQueries({ queryKey: ["credit-balance"] });
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Couldn't generate a script. Try again.",
      ),
  });

  const handleSelectOption = (key: string) => {
    const option = scriptOptions.find((o) => o.key === key);
    if (!option) return;
    setSelectedOption(key);
    setSections(option.sections);
  };

  const updateSection = (id: string, text: string) => {
    setSections((prev) => prev.map((s) => (s.id === id ? { ...s, text } : s)));
  };

  const rewriteMutation = useMutation({
    mutationFn: async ({ key, targets }: { key: string; action: string; targets: Section[] }) => {
      const rewrite = async (s: Section) => {
        const { text } = await rewriteScriptFn({
          data: { sectionText: s.text, action: rewriteActionFor(key), tone },
        });
        return { id: s.id, text };
      };
      // Each call holds its highest price first, so with few credits left they go one after another.
      if ((available ?? 0) >= scriptRewriteCost(targets.length).max) {
        return Promise.all(targets.map(rewrite));
      }
      const updates: Awaited<ReturnType<typeof rewrite>>[] = [];
      for (const target of targets) updates.push(await rewrite(target));
      return updates;
    },
    onSuccess: (updates) => {
      setSections((prev) =>
        prev.map((s) => {
          const update = updates.find((u) => u.id === s.id);
          return update ? { ...s, text: update.text } : s;
        }),
      );
      queryClient.invalidateQueries({ queryKey: ["credit-balance"] });
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "Couldn't rewrite that section. Try again.",
      ),
    onSettled: () => setProcessingAction(null),
  });

  function rewriteActionFor(key: string): string {
    if (key.startsWith("section-")) return "rewrite";
    if (key.startsWith("tone-")) return key;
    return key;
  }

  const runAction = (key: string) => {
    setProcessingAction(key);
    if (key.startsWith("section-")) {
      const sectionId = key.slice("section-".length);
      const target = sections.find((s) => s.id === sectionId);
      if (!target) {
        setProcessingAction(null);
        return;
      }
      rewriteMutation.mutate({ key, action: rewriteActionFor(key), targets: [target] });
      return;
    }
    if (sections.length === 0) {
      setProcessingAction(null);
      return;
    }
    rewriteMutation.mutate({ key, action: rewriteActionFor(key), targets: sections });
  };

  const available = creditAccount?.available;
  const cannotAfford = (cost: CreditEstimate) =>
    available !== undefined && available < cost.typical;
  const scriptCost = scriptGenerateCost(effectiveMultiOption, quality);
  // Changing the whole script is one AI call per section.
  const wholeScriptCost = scriptRewriteCost(Math.max(sections.length, 1));
  const selected = scriptOptions.find((o) => o.key === selectedOption);

  const fullText = sections.map((s) => s.text).join(" ");
  const stats = useMemo(() => {
    const words = fullText.trim() ? fullText.trim().split(/\s+/).length : 0;
    const chars = fullText.length;
    const minutes = Math.max(1, Math.round(words / 150));
    return { words, chars, minutes };
  }, [fullText]);

  function downloadBlob(content: string, mime: string, extension: string) {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(title || "untitled-script").replace(/[^a-z0-9-_]+/gi, "-")}.${extension}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportPlainText() {
    if (sections.length === 0) return;
    downloadBlob(
      `${title || "Untitled script"}\n\n${sections.map((s) => `${s.label}\n${s.text}`).join("\n\n")}`,
      "text/plain",
      "txt",
    );
  }

  function exportMarkdown() {
    if (sections.length === 0) return;
    downloadBlob(
      `# ${title || "Untitled script"}\n\n${sections.map((s) => `## ${s.label}\n\n${s.text}`).join("\n\n")}`,
      "text/markdown",
      "md",
    );
  }

  const newScript = (
    <Button variant="ghost" onClick={startNew}>
      New script
    </Button>
  );

  return (
    <div className="space-y-8">
      <PagePanel title="Script options">
        <div className="space-y-5">
          <PlatformPicker value={platformId} onChange={handlePlatformChange} />
          <Field label="Content type">
            <Select
              value={contentType}
              onValueChange={(type) => {
                setContentType(type);
                setDuration(startingDuration(platform, type));
              }}
            >
              <SelectTrigger aria-label="Content type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {platform.contentTypes.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Length">
            <ChipGroup options={platform.durations} value={duration} onChange={setDuration} />
          </Field>
          <Field label="Tone">
            <Select value={tone} onValueChange={setTone}>
              <SelectTrigger aria-label="Tone">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {tones.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Audience">
            <Input
              aria-label="Audience"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="e.g. early-stage creators"
            />
          </Field>
          <Field
            label="Quality"
            hint={
              quality === "best" ? "Thinks longer first. Slower, and uses more credits." : undefined
            }
          >
            <ChipGroup
              options={["Fast", "Best"]}
              value={quality === "best" ? "Best" : "Fast"}
              onChange={(v) => setQuality(v === "Best" ? "best" : "fast")}
            />
          </Field>
          <MoreOptions>
            <Field label="Language">
              <Select value={language} onValueChange={setLanguage}>
                <SelectTrigger aria-label="Language">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {languages.map((o) => (
                    <SelectItem key={o} value={o}>
                      {o}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={`Creativity: ${creativity[0]}%`}>
              <Slider
                aria-label="Creativity"
                value={creativity}
                onValueChange={setCreativity}
                max={100}
                step={5}
              />
            </Field>
            <PaidFeature enabled={canMultiOption}>
              <div className="flex min-h-11 items-center justify-between gap-3">
                <span className="text-[13px] font-medium text-foreground">Write 3 options</span>
                <Switch
                  aria-label="Write 3 options"
                  checked={effectiveMultiOption}
                  onCheckedChange={setMultiOption}
                />
              </div>
            </PaidFeature>
          </MoreOptions>
        </div>
      </PagePanel>

      <header className="flex items-center justify-between gap-4">
        <h1 className="text-[28px] font-medium tracking-[-0.03em] sm:text-[32px]">Script Studio</h1>
        <PagePanelButton>
          <SlidersHorizontal />
          Options
        </PagePanelButton>
      </header>

      <Composer
        summary={[
          platform.label,
          contentType,
          duration,
          tone,
          ...(quality === "best" ? ["Best quality"] : []),
        ]}
        cost={scriptCost}
        available={available}
        busy={generateMutation.isPending}
        disabled={!topic.trim()}
        action="Write script"
        onGenerate={() => generateMutation.mutate()}
      >
        <label htmlFor="script-topic" className="text-[13px] font-medium text-foreground">
          What is this script about?
        </label>
        <Textarea
          id="script-topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. Three mistakes new creators make in their first month"
          className="mt-2 min-h-[92px] text-[16px] md:text-[16px]"
        />
      </Composer>

      {generateMutation.isPending ? (
        <GeneratingState waiting={waiting} label="Writing hook, beats and CTA" />
      ) : !hasGenerated ? (
        <div className="grid items-start gap-8">
          <RecentWork
            feature="script-studio"
            operations={["script.generate"]}
            title="Recent scripts"
          />
          <PlatformTips platform={platform} />
        </div>
      ) : (
        <>
          {scriptOptions.length > 1 ? (
            <section>
              <SectionLabel aside={newScript}>Choose a version</SectionLabel>
              <div className="grid gap-4 md:grid-cols-3">
                {scriptOptions.map((option) => (
                  <OptionCard
                    key={option.key}
                    label={option.label}
                    title={option.sections[0]?.text ?? ""}
                    recommended={option.recommended}
                    selected={selectedOption === option.key}
                    onSelect={() => handleSelectOption(option.key)}
                  >
                    <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-text-muted">
                      {option.sections[2]?.text}
                    </p>
                    {option.rationale ? (
                      <p className="mt-3 text-[13px] leading-relaxed text-accent-brand">
                        {option.rationale}
                      </p>
                    ) : null}
                  </OptionCard>
                ))}
              </div>
            </section>
          ) : null}

          {scriptOptions.length === 1 ? (
            <SectionLabel aside={newScript}>Your script</SectionLabel>
          ) : null}
          {selected ? (
            <section aria-label="Editor" className="rounded-3xl bg-surface">
              <div className="flex items-center gap-3 px-4 pt-4 sm:px-6">
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  aria-label="Script title"
                  className="h-11 border-none bg-transparent px-0 text-[20px] font-medium tracking-[-0.01em] md:text-[20px]"
                  placeholder="Untitled script"
                />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline">
                      <Download />
                      Export
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={exportMarkdown}>Markdown</DropdownMenuItem>
                    <DropdownMenuItem onClick={exportPlainText}>Plain text</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
              {scriptOptions.length === 1 && selected.rationale ? (
                <p className="px-4 text-[13px] text-text-muted sm:px-6">{selected.rationale}</p>
              ) : null}

              <TooltipProvider delayDuration={200}>
                <div
                  role="group"
                  aria-label="Change the whole script"
                  className="mt-3 grid grid-cols-3 items-center gap-1 border-y sm:flex sm:flex-wrap [&_button]:max-sm:gap-1.5 [&_button]:max-sm:px-0 [&_button]:max-sm:text-[13px] border-border-subtle px-2 py-2 sm:px-4"
                >
                  {aiActions.map((a) => {
                    return (
                      <Tooltip key={a.key}>
                        <TooltipTrigger asChild>
                          <Button
                            variant="ghost"
                            onClick={() => runAction(a.key)}
                            disabled={processingAction === a.key || cannotAfford(wholeScriptCost)}
                          >
                            {processingAction === a.key ? (
                              <RefreshCw className="animate-spin" />
                            ) : (
                              <a.icon />
                            )}
                            {a.label}
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>
                          <CostHint cost={wholeScriptCost} available={available} />
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                  <DropdownMenu open={tonePickerOpen} onOpenChange={setTonePickerOpen}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        disabled={cannotAfford(wholeScriptCost)}
                        aria-label={`Change tone. ${formatEstimate(wholeScriptCost)}`}
                      >
                        <Rows3 />
                        Change tone
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <div className="px-2 py-1.5">
                        <CostHint cost={wholeScriptCost} available={available} />
                      </div>
                      {tones.map((t) => (
                        <DropdownMenuItem key={t} onClick={() => runAction(`tone-${t}`)}>
                          {t}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </TooltipProvider>

              <div className="divide-y divide-border-subtle px-4 sm:px-6">
                {sections.map((s) => (
                  <div
                    key={s.id}
                    className="grid gap-x-6 gap-y-1 py-5 md:grid-cols-[120px_minmax(0,1fr)_auto]"
                  >
                    <h3 className="pt-2 text-[13px] font-medium text-text-muted">{s.label}</h3>
                    <Textarea
                      aria-label={s.label}
                      value={s.text}
                      onChange={(e) => updateSection(s.id, e.target.value)}
                      className="field-sizing-content min-h-[44px] resize-none border-none bg-transparent px-2 text-[16px] leading-relaxed md:text-[16px]"
                    />
                    <Button
                      variant="ghost"
                      className="justify-self-start text-text-muted"
                      onClick={() => runAction(`section-${s.id}`)}
                      disabled={
                        processingAction === `section-${s.id}` || cannotAfford(scriptRewriteCost())
                      }
                      title={formatEstimate(scriptRewriteCost())}
                      aria-label={`Regenerate section: ${s.label}`}
                    >
                      <RefreshCw
                        className={
                          processingAction === `section-${s.id}` ? "animate-spin" : undefined
                        }
                      />
                      Regenerate
                    </Button>
                  </div>
                ))}
              </div>
              <p className="border-t border-border-subtle px-4 py-4 text-[13px] text-text-muted sm:px-6">
                {stats.words} words · {stats.chars} characters · about {stats.minutes} min
              </p>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

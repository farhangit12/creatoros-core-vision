import { useEffect, useRef, useState } from "react";
import { finishStudioRequest } from "@/lib/studio-request";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  RefreshCw,
  Undo2,
  Redo2,
  Download,
  ChevronDown,
  CalendarDays,
  SlidersHorizontal,
  Maximize2,
} from "lucide-react";
import { SectionLabel } from "@/components/app/primitives";
import { PagePanel, PagePanelButton } from "@/components/app/page-panel";
import { ReferenceImageField, useReferenceImage } from "@/components/app/reference-image";
import {
  aspectClass,
  CROPS,
  Frame,
  gridClass,
  Results,
  studioSplit,
} from "@/components/app/studio-results";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Field,
  ChipGroup,
  Composer,
  CostHint,
  PlatformPicker,
  PlatformTips,
  RecentWork,
  usePlatform,
  OptionCard,
  ContextActions,
  GeneratingState,
  WireLine,
} from "@/components/app/studio-kit";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { generateThumbnailAction } from "@/lib/server/ai/thumbnail-studio";
import { downloadEdited } from "@/lib/image-export";
import {
  sharedPictureUrl,
  editedPictureUrl,
  type PictureExport,
} from "@/lib/image-edit-transforms";
import { ImageLightbox } from "@/components/app/image-lightbox";
import { getGeneration } from "@/lib/server/ai/history";
import { getCreditBalance } from "@/lib/server/credits";
import { formatEstimate, imageCost, planOf, type CreditEstimate, type PlanId } from "@/lib/credits";
import type { ImageQuality } from "@/lib/ai/image-size";
import { hasFeature } from "@/lib/plan-features";
import { useBrief, useOpensWithOther } from "@/components/app/use-brief";
import { useDraft } from "@/components/app/use-draft";
import { PaidFeature } from "@/components/app/paid-feature-gate";
import { platforms } from "@/lib/creator-data";

export const Route = createFileRoute("/_app/thumbnail-studio")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { referenceImageUrl?: string; reedit?: string } => ({
    ...(typeof search["referenceImageUrl"] === "string"
      ? { referenceImageUrl: search["referenceImageUrl"] }
      : {}),
    ...(typeof search["reedit"] === "string" ? { reedit: search["reedit"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Thumbnail Studio — Cognition AI" },
      {
        name: "description",
        content:
          "Compose click-worthy frames from layout presets, typography and generated imagery.",
      },
      { property: "og:title", content: "Thumbnail Studio — Cognition AI" },
      {
        property: "og:description",
        content:
          "Compose click-worthy frames from layout presets, typography and generated imagery.",
      },
    ],
  }),
  component: ThumbnailStudioPage,
});

const styles = ["Bold text", "Cinematic", "Minimal", "Face-forward", "Documentary"];
const positions = ["TL", "TC", "TR", "ML", "MC", "MR", "BL", "BC", "BR"] as const;
type Position = (typeof positions)[number];
const counts = [1, 2, 4] as const;
// Longer titles don't fit a thumbnail, so they are not put on it automatically.
const MAX_HEADLINE = 60;

type Variation = {
  id: string;
  label: string;
  rationale: string;
  url: string;
  assetId: string;
};

const posClass: Record<Position, string> = {
  TL: "items-start justify-start text-left",
  TC: "items-start justify-center text-center",
  TR: "items-start justify-end text-right",
  ML: "items-center justify-start text-left",
  MC: "items-center justify-center text-center",
  MR: "items-center justify-end text-right",
  BL: "items-end justify-start text-left",
  BC: "items-end justify-center text-center",
  BR: "items-end justify-end text-right",
};

const positionNames: Record<Position, string> = {
  TL: "top left",
  TC: "top centre",
  TR: "top right",
  ML: "middle left",
  MC: "centre",
  MR: "middle right",
  BL: "bottom left",
  BC: "bottom centre",
  BR: "bottom right",
};

function ThumbnailStudioPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { id, setId, platform } = usePlatform("youtube");
  const [waiting, setWaiting] = useState(false);
  const [topic, setTopic] = useState("");
  const [ratio, setRatio] = useState(platform.aspectRatios[0] ?? "16:9");
  const [style, setStyle] = useState(styles[0] ?? "Bold text");
  const [count, setCount] = useState<(typeof counts)[number]>(1);
  const [quality, setQuality] = useState<ImageQuality>("draft");
  // Whether the thumbnails on screen are drafts, whatever the option says now.
  const [showingDrafts, setShowingDrafts] = useState(false);
  const [status, setStatus] = useState<"idle" | "generating" | "done">("idle");
  const [variations, setVariations] = useState<Variation[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const overlayRef = useRef<HTMLDivElement>(null);
  const [overlay, setOverlay] = useState("");
  const [fontSize, setFontSize] = useState(22);
  const [position, setPosition] = useState<Position>("BC");
  const [history, setHistory] = useState<string[]>([]);
  const [future, setFuture] = useState<string[]>([]);

  // Real, Cloudinary-rendered edits, baked into the actual preview/export
  // URL (unlike the overlay text above, which is a client-side CSS overlay
  // only) -- same mechanism as Image Studio's Shadows/Highlights/Upscale.
  const [shadows, setShadows] = useState(0);
  const [highlights, setHighlights] = useState(0);
  const [upscale, setUpscale] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [exportSize, setExportSize] = useState<{ width: number; height: number } | null>(null);

  const reference = useReferenceImage();

  // Picks up an image handed off from Image Studio's "Use as thumbnail"
  // action -- already a real, hosted Cloudinary URL, so it's used directly
  // as the reference image with no re-upload needed.
  const search = Route.useSearch();
  const opensWithOther = useOpensWithOther();
  useEffect(() => {
    if (!search.referenceImageUrl) return;
    reference.use(search.referenceImageUrl);
    void navigate({ to: "/thumbnail-studio", search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.referenceImageUrl]);

  const getGenerationFn = useServerFn(getGeneration);

  const getCreditBalanceFn = useServerFn(getCreditBalance);
  const { data: creditAccount } = useQuery({
    queryKey: ["credit-balance"],
    queryFn: () => getCreditBalanceFn(),
  });
  const planId = (creditAccount?.planId as PlanId | undefined) ?? "free";
  const canReferenceImage = hasFeature(planId, "thumbnail.referenceImage");
  const canUpscale = hasFeature(planId, "thumbnail.upscale");
  const thumbnailBatchLimit = planOf(planId).thumbnailsAtOnce;

  // Same defensive clamp as image-studio.tsx: catches a re-edit prefill
  // (line ~286) restoring a count from before a plan downgrade, so it can't
  // silently land the user on a blocked Generate button.
  useEffect(() => {
    if (count > thumbnailBatchLimit) {
      const clamped = [...counts].reverse().find((c) => c <= thumbnailBatchLimit) ?? counts[0];
      setCount(clamped as (typeof counts)[number]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thumbnailBatchLimit]);

  useEffect(() => {
    if (!search.reedit) return;
    getGenerationFn({ data: { generationId: search.reedit } })
      .then((gen) => {
        const input = gen.input as {
          topic?: string;
          platform?: string;
          aspectRatio?: string;
          style?: string;
          count?: number;
          quality?: ImageQuality;
          referenceImageUrl?: string;
        } | null;
        if (!input) return;
        setTopic(input.topic ?? "");
        const matchedPlatform = platforms.find((p) => p.label === input.platform);
        if (matchedPlatform) setId(matchedPlatform.id);
        if (input.aspectRatio) setRatio(input.aspectRatio);
        if (input.style) setStyle(input.style);
        setQuality(input.quality ?? "full");
        if (input.count && (counts as readonly number[]).includes(input.count)) {
          setCount(input.count as (typeof counts)[number]);
        }
        if (input.referenceImageUrl) {
          reference.use(input.referenceImageUrl);
        }
        toast.success("Reopened your original generation.");
      })
      .catch(() => toast.error("Couldn't load that creation."));
    void navigate({ to: "/thumbnail-studio", search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.reedit]);

  const generateThumbnailFn = useServerFn(generateThumbnailAction);

  const generateMutation = useMutation({
    // With the id of a draft, that one is made again in full size.
    mutationFn: (draftId: string | null) =>
      finishStudioRequest(
        generateThumbnailFn({
          data: {
            topic,
            aspectRatio: ratio,
            ...(style ? { style } : {}),
            platform: platform.label,
            ...(draftId
              ? { count: 1, fromAssetId: draftId }
              : {
                  count,
                  quality,
                  ...(reference.url ? { referenceImageUrl: reference.url } : {}),
                }),
          },
        }),
        setWaiting,
      ),
    onSuccess: (result, draftId) => {
      setShowingDrafts(!draftId && quality === "draft");
      setVariations(
        result.variations.map((v) => ({
          id: v.id,
          label: v.label,
          rationale: v.rationale,
          url: v.asset.url,
          assetId: v.asset.id,
        })),
      );
      // The headline goes on as real text, which image models can't spell reliably.
      const headline = topic.trim();
      if (!overlay && headline.length <= MAX_HEADLINE) setOverlay(headline);
      if (result.variations.length === 1) setSelected(result.variations[0]?.id ?? null);
      setStatus("done");
      queryClient.invalidateQueries({ queryKey: ["credit-balance"] });
    },
    onError: (error, draftId) => {
      toast.error(
        error instanceof Error ? error.message : "Couldn't generate thumbnails. Try again.",
      );
      setStatus(draftId ? "done" : "idle");
    },
  });

  function changePlatform(next: typeof id) {
    setId(next);
    // Keep the shape when the new platform supports it.
    const shapes = platforms.find((p) => p.id === next)?.aspectRatios ?? [];
    if (!shapes.includes(ratio)) setRatio(shapes[0] ?? ratio);
  }

  useDraft(
    "thumbnail",
    topic.trim() ? { topic, id, ratio, style } : null,
    (kept) => {
      setTopic(kept.topic);
      setId(kept.id);
      setRatio(kept.ratio);
      setStyle(kept.style);
    },
    opensWithOther,
  );

  useBrief("/thumbnail-studio", (brief) => {
    if (brief.platform) changePlatform(brief.platform);
    setTopic(brief.topic);
  });

  function generate() {
    setStatus("generating");
    setVariations([]);
    setSelected(null);
    generateMutation.mutate(null);
  }

  function makeFullSize(draftId: string) {
    setStatus("generating");
    setSelected(null);
    generateMutation.mutate(draftId);
  }

  function pushHistory(prevOverlay: string) {
    setHistory((h) => [...h, prevOverlay]);
    setFuture([]);
  }

  function undo() {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setFuture((f) => [overlay, ...f]);
      setOverlay(prev ?? overlay);
      return h.slice(0, -1);
    });
  }

  function redo() {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory((h) => [...h, overlay]);
      setOverlay(next ?? overlay);
      return f.slice(1);
    });
  }

  useEffect(() => {
    setShadows(0);
    setHighlights(0);
    setUpscale(false);
    setExportSize(null);
  }, [selected]);

  const available = creditAccount?.available;
  const cannotAfford = (cost: CreditEstimate) =>
    available !== undefined && available < cost.typical;
  const cost = imageCost({
    kind: "thumbnail",
    aspectRatio: ratio,
    quality,
    hasReference: Boolean(reference.url),
    count,
  });
  const fullSizeCost = imageCost({
    kind: "thumbnail",
    aspectRatio: ratio,
    hasReference: true,
    count: 1,
  });
  const selectedVariation = variations.find((v) => v.id === selected);
  const effectiveUpscale = upscale && canUpscale;
  const edits = { shadows, highlights, upscale: effectiveUpscale, removeBackground: false };
  const editedVariationUrl = selectedVariation
    ? editedPictureUrl(selectedVariation, edits)
    : undefined;

  useEffect(() => {
    if (!selectedVariation || !editedVariationUrl) return;
    setEditLoading(editedVariationUrl !== selectedVariation.url);
  }, [editedVariationUrl, selectedVariation]);

  const exportThumbnail = async (format: PictureExport["format"]) => {
    if (!selectedVariation) return;
    const text = overlay.trim();
    if (!text && exportSize) {
      const a = document.createElement("a");
      a.href = editedPictureUrl(selectedVariation, edits, {
        format,
        size: exportSize,
        download: true,
      });
      a.click();
      return;
    }
    try {
      const out = { format: "png", size: exportSize, download: false } as const;
      await downloadEdited(editedPictureUrl(selectedVariation, edits, out), {
        format,
        name: "creatoros-thumbnail",
        ...(exportSize ? {} : { ratio }),
        ...(text
          ? {
              text: {
                text,
                fontSize,
                position,
                previewWidth: overlayRef.current?.clientWidth || 640,
              },
            }
          : {}),
      });
    } catch {
      toast.error("Couldn't export the thumbnail. Check your connection and try again.");
    }
  };

  return (
    <div className="space-y-8">
      <PagePanel title="Thumbnail options">
        <div className="space-y-5">
          <PlatformPicker value={id} onChange={changePlatform} />
          <Field label="Shape">
            <ChipGroup options={platform.aspectRatios} value={ratio} onChange={setRatio} />
          </Field>
          <Field label="Style">
            <ChipGroup options={styles} value={style} onChange={setStyle} />
          </Field>
          <Field
            label="Size"
            hint={
              quality === "draft"
                ? "Small, quick pictures that cost less. Make the one you like full size."
                : undefined
            }
          >
            <ChipGroup
              options={["Draft", "Full size"]}
              value={quality === "draft" ? "Draft" : "Full size"}
              onChange={(v) => setQuality(v === "Draft" ? "draft" : "full")}
            />
          </Field>
          <Field label="How many">
            <ChipGroup
              options={counts.filter((c) => c <= thumbnailBatchLimit || c === count).map(String)}
              value={String(count)}
              onChange={(v) => setCount(Number(v) as (typeof counts)[number])}
              disabled={status === "generating"}
            />
            {count > thumbnailBatchLimit ? (
              <p className="text-[13px] text-danger">
                Your plan allows up to {thumbnailBatchLimit} at a time.
              </p>
            ) : null}
          </Field>
          <PaidFeature enabled={canReferenceImage}>
            <ReferenceImageField image={reference} />
          </PaidFeature>
        </div>
      </PagePanel>

      <header className="flex items-center justify-between gap-4">
        <h1 className="text-[28px] font-medium tracking-[-0.03em] sm:text-[32px]">
          Thumbnail Studio
        </h1>
        <PagePanelButton>
          <SlidersHorizontal />
          Options
        </PagePanelButton>
      </header>

      <Composer
        summary={[platform.label, ratio, style, ...(quality === "draft" ? ["Draft"] : [])]}
        cost={cost}
        available={available}
        busy={status === "generating"}
        disabled={!topic.trim() || count > thumbnailBatchLimit}
        action={count > 1 ? `Create ${count} thumbnails` : "Create thumbnail"}
        onGenerate={generate}
      >
        <label htmlFor="thumbnail-topic" className="text-[13px] font-medium text-foreground">
          Video title or topic
        </label>
        <Input
          id="thumbnail-topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. I tried the $1 vs $1000 setup"
          className="mt-2 h-12 text-[16px] md:text-[16px]"
        />
      </Composer>

      {status === "generating" ? (
        <div className="space-y-4">
          <GeneratingState waiting={waiting} label="Creating your thumbnails" />
          <div className={gridClass(count, ratio)}>
            {Array.from({ length: count }, (_, i) => (
              <WireLine key={i} className={`w-full ${aspectClass(ratio)}`} />
            ))}
          </div>
        </div>
      ) : variations.length === 0 ? (
        <div className="grid items-start gap-8">
          <RecentWork
            feature="thumbnail-studio"
            operations={["thumbnail.generate"]}
            title="Recent thumbnails"
          />
          <PlatformTips platform={platform} />
        </div>
      ) : (
        <div className={studioSplit(variations.length, ratio)}>
          <Results
            items={variations}
            ratio={ratio}
            actions={
              <Button
                variant="outline"
                disabled={cannotAfford(cost)}
                onClick={generate}
                title={formatEstimate(cost)}
              >
                <RefreshCw />
                Regenerate
              </Button>
            }
          >
            <div className={gridClass(variations.length, ratio)}>
              {variations.map((v) => (
                <OptionCard
                  key={v.id}
                  label={v.label}
                  selected={selected === v.id}
                  onSelect={() => setSelected(v.id)}
                  meta={v.rationale}
                  footer={
                    showingDrafts ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <Button
                          variant="outline"
                          disabled={cannotAfford(fullSizeCost)}
                          onClick={() => makeFullSize(v.assetId)}
                          title={formatEstimate(fullSizeCost)}
                        >
                          <Maximize2 />
                          Make full size
                        </Button>
                        <CostHint cost={fullSizeCost} available={available} />
                      </div>
                    ) : null
                  }
                >
                  <Frame ratio={ratio} url={v.url} onExpand={() => setLightboxUrl(v.url)} />
                </OptionCard>
              ))}
            </div>
          </Results>
          {selectedVariation ? (
            <section>
              <SectionLabel
                aside={
                  <div className="flex gap-1">
                    <Button variant="ghost" onClick={undo} disabled={history.length === 0}>
                      <Undo2 />
                      Undo
                    </Button>
                    <Button variant="ghost" onClick={redo} disabled={future.length === 0}>
                      <Redo2 />
                      Redo
                    </Button>
                  </div>
                }
              >
                Edit
              </SectionLabel>
              <div className="grid items-start gap-6 rounded-3xl bg-surface p-4 sm:p-6 md:grid-cols-2">
                <Frame
                  ratio={ratio}
                  url={editedVariationUrl ?? selectedVariation.url}
                  loading={editLoading}
                  onLoad={() => setEditLoading(false)}
                  fit
                  className="mx-auto"
                >
                  {overlay ? (
                    <div
                      ref={overlayRef}
                      className={`absolute inset-0 z-10 flex ${posClass[position]}`}
                    >
                      <span
                        className="m-3 max-w-full break-words font-medium leading-tight text-white [text-shadow:0_1px_6px_rgb(0_0_0/0.7)]"
                        style={{ fontSize: `${fontSize}px` }}
                      >
                        {overlay}
                      </span>
                    </div>
                  ) : null}
                </Frame>
                <div className="flex h-full flex-col gap-6">
                  <Tabs defaultValue="text">
                    <TabsList>
                      <TabsTrigger value="text">Text</TabsTrigger>
                      <TabsTrigger value="size">Size</TabsTrigger>
                      <TabsTrigger value="enhance">Enhance</TabsTrigger>
                    </TabsList>
                    <TabsContent value="text" className="mt-5 space-y-5">
                      <Field label="Text overlay" hint="Included in the file you export.">
                        <Input
                          aria-label="Text overlay"
                          value={overlay}
                          onChange={(e) => {
                            pushHistory(overlay);
                            setOverlay(e.target.value);
                          }}
                          placeholder="Add a headline over the frame"
                        />
                      </Field>
                      <Field label={`Font size: ${fontSize}px`}>
                        <Slider
                          aria-label="Font size"
                          value={[fontSize]}
                          min={12}
                          max={48}
                          step={1}
                          onValueChange={([v]) => setFontSize(v ?? fontSize)}
                        />
                      </Field>
                      <Field label="Text position">
                        <div className="grid w-36 grid-cols-3 gap-1">
                          {positions.map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setPosition(p)}
                              aria-pressed={position === p}
                              aria-label={`Position ${positionNames[p]}`}
                              className="group grid h-11 cursor-pointer place-items-center rounded-xl bg-surface-2 hover:bg-surface-3 aria-pressed:bg-accent-tint"
                            >
                              <span className="size-1.5 rounded-full bg-text-muted group-aria-pressed:size-2.5 group-aria-pressed:bg-accent-brand" />
                            </button>
                          ))}
                        </div>
                      </Field>
                    </TabsContent>
                    <TabsContent value="size" className="mt-5 space-y-5">
                      <Field label="Crop">
                        <ChipGroup options={CROPS} value={ratio} onChange={setRatio} />
                      </Field>
                      <Field
                        label="Export size"
                        {...(exportSize ? {} : { hint: "Original size until you choose one." })}
                      >
                        <ChipGroup
                          options={["1280×720", "1920×1080", "1080×1080"]}
                          value={exportSize ? `${exportSize.width}×${exportSize.height}` : ""}
                          onChange={(size) => {
                            const [w, h] = size.split("×").map(Number);
                            setExportSize({ width: w!, height: h! });
                          }}
                        />
                      </Field>
                    </TabsContent>
                    <TabsContent value="enhance" className="mt-5 space-y-5">
                      <Field label={`Shadows: ${shadows}`} hint="Lifts shadow detail.">
                        <Slider
                          aria-label="Shadows"
                          value={[shadows]}
                          min={0}
                          max={100}
                          onValueChange={([v]) => setShadows(v ?? shadows)}
                        />
                      </Field>
                      <Field
                        label={`Highlights: ${highlights}`}
                        hint="Lower it to recover bright areas."
                      >
                        <Slider
                          aria-label="Highlights"
                          value={[highlights]}
                          min={-50}
                          max={50}
                          onValueChange={([v]) => setHighlights(v ?? highlights)}
                        />
                      </Field>
                      <PaidFeature enabled={canUpscale}>
                        <div className="flex min-h-11 items-center justify-between gap-3">
                          <span className="text-[13px] font-medium text-foreground">
                            AI upscale
                            <span className="block font-normal text-text-muted">
                              4x size. The first one takes a few seconds.
                            </span>
                          </span>
                          <Switch
                            aria-label="AI upscale"
                            checked={effectiveUpscale}
                            onCheckedChange={setUpscale}
                          />
                        </div>
                      </PaidFeature>
                    </TabsContent>
                  </Tabs>
                  <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border-subtle pt-5">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button>
                          <Download />
                          Export
                          <ChevronDown />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                        {(["png", "jpg"] as const).map((format) => (
                          <DropdownMenuItem
                            key={format}
                            onClick={() => void exportThumbnail(format)}
                          >
                            {format.toUpperCase()}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <ContextActions
                      actions={[
                        {
                          label: "Add to planner",
                          icon: CalendarDays,
                          onClick: () =>
                            navigate({
                              to: "/content-planner",
                              search: {
                                title: topic.trim() || "Untitled thumbnail",
                                platform: id,
                                coverImage: sharedPictureUrl(selectedVariation, edits),
                              },
                            }),
                        },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <p className="rounded-3xl bg-surface p-5 text-[14px] text-text-muted">
              Select a thumbnail to edit or export it.
            </p>
          )}
        </div>
      )}

      <ImageLightbox url={lightboxUrl} onOpenChange={(open) => !open && setLightboxUrl(null)} />
    </div>
  );
}

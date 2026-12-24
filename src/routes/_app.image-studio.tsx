import { useEffect, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import {
  RefreshCw,
  Copy,
  Download,
  ChevronDown,
  FolderKanban,
  Wand2,
  Eraser,
  RotateCcw,
  SlidersHorizontal,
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
  MoreOptions,
  PlatformPicker,
  PlatformTips,
  RecentWork,
  usePlatform,
  OptionCard,
  ContextActions,
  CostHint,
  GeneratingState,
  WireLine,
} from "@/components/app/studio-kit";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { createImageVariationAction, generateImageAction } from "@/lib/server/ai/image-studio";
import { applyImageEdits } from "@/lib/image-edit-transforms";
import { ImageLightbox } from "@/components/app/image-lightbox";
import { listProjects } from "@/lib/server/projects";
import { linkAssetToProject } from "@/lib/server/project-content";
import { getGeneration } from "@/lib/server/ai/history";
import { getCreditBalance } from "@/lib/server/credits";
import { imageCost, isUnlimitedPlan, type PlanId } from "@/lib/credits";
import { hasFeature, maxImageBatch } from "@/lib/plan-features";
import { PaidFeatureLock } from "@/components/app/paid-feature-gate";
import { platforms } from "@/lib/creator-data";

/** Same Cloudinary "force download" pattern already used by the Files module,
 * generalized to also apply a format conversion and target dimensions via
 * Cloudinary's own URL transforms -- no new backend needed. */
function toExportUrl(url: string, opts: { format: string; width: number; height: number }): string {
  const transform = `f_${opts.format},w_${opts.width},h_${opts.height},c_fill,fl_attachment`;
  return url.replace("/upload/", `/upload/${transform}/`);
}

export const Route = createFileRoute("/_app/image-studio")({
  validateSearch: (search: Record<string, unknown>): { reedit?: string } => ({
    ...(typeof search["reedit"] === "string" ? { reedit: search["reedit"] } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Image Studio — CreatorOS AI" },
      {
        name: "description",
        content: "Generate and iterate on brand-consistent imagery, covers and social assets.",
      },
      { property: "og:title", content: "Image Studio — CreatorOS AI" },
      {
        property: "og:description",
        content: "Generate and iterate on brand-consistent imagery, covers and social assets.",
      },
    ],
  }),
  component: ImageStudioPage,
});

const useCases = ["Post", "Story", "Blog header", "Cover art", "B-roll frame"];
const styles = ["Photoreal", "Illustration", "3D render", "Editorial", "Graphic"];
const counts = [1, 2, 4] as const;

type Img = { id: string; url: string };

function ImageStudioPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { id, setId, platform } = usePlatform("instagram");
  const [prompt, setPrompt] = useState("");
  const [negativePrompt, setNegativePrompt] = useState("");
  const [overlayText, setOverlayText] = useState("");
  const [useCase, setUseCase] = useState(useCases[0] ?? "Post");
  const [ratio, setRatio] = useState(platform.aspectRatios[0] ?? "16:9");
  const [style, setStyle] = useState(styles[0] ?? "Photoreal");
  // Was hardcoded to 4 -- landed a Free-plan account (limit 2) on an
  // already-disabled Generate button on first load, before they'd touched
  // anything. 1 works for every plan; the clamp effect below also catches a
  // re-edit prefill (below) restoring a higher count from before a
  // downgrade.
  const [count, setCount] = useState<(typeof counts)[number]>(1);

  const reference = useReferenceImage();

  const [status, setStatus] = useState<"idle" | "generating" | "done">("idle");
  const [images, setImages] = useState<Img[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  const [width, setWidth] = useState(1080);
  const [height, setHeight] = useState(1920);
  const [lockAspect, setLockAspect] = useState(true);
  const [exposure, setExposure] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [saturation, setSaturation] = useState(0);
  const [warmth, setWarmth] = useState(0);

  // Real, Cloudinary-rendered edits (unlike exposure/contrast/saturation/
  // warmth above, which are CSS-only preview and never touch the exported
  // file) -- these are baked into the actual URL used for both preview and
  // export/download. Reset per-selection below.
  const [shadows, setShadows] = useState(0);
  const [highlights, setHighlights] = useState(0);
  const [upscale, setUpscale] = useState(false);
  const [removeBackground, setRemoveBackground] = useState(false);
  const [editLoading, setEditLoading] = useState(false);

  const search = Route.useSearch();
  const getGenerationFn = useServerFn(getGeneration);

  const getCreditBalanceFn = useServerFn(getCreditBalance);
  const { data: creditAccount } = useQuery({
    queryKey: ["credit-balance"],
    queryFn: () => getCreditBalanceFn(),
  });
  const planId = (creditAccount?.planId as PlanId | undefined) ?? "free";
  const planUnlimited = isUnlimitedPlan(planId);
  const canReferenceImage = hasFeature(planId, "image.referenceImage");
  const canUpscale = hasFeature(planId, "image.upscale");
  const canRemoveBackground = hasFeature(planId, "image.removeBackground");
  const imageBatchLimit = maxImageBatch(planId);

  // Catches the re-edit prefill above (line ~269) restoring a count from
  // before a plan downgrade -- same "effective value re-derived where
  // applied" pattern used for the upscale/removeBackground toggles
  // elsewhere in this file, so a stale value can't silently land the user
  // on a blocked Generate button.
  useEffect(() => {
    if (count > imageBatchLimit) {
      const clamped = [...counts].reverse().find((c) => c <= imageBatchLimit) ?? counts[0];
      setCount(clamped as (typeof counts)[number]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageBatchLimit]);

  useEffect(() => {
    if (!search.reedit) return;
    getGenerationFn({ data: { generationId: search.reedit } })
      .then((gen) => {
        const input = gen.input as {
          prompt?: string;
          negativePrompt?: string;
          overlayText?: string;
          platform?: string;
          useCase?: string;
          aspectRatio?: string;
          style?: string;
          count?: number;
          referenceImageUrl?: string;
        } | null;
        if (!input) return;
        setPrompt(input.prompt ?? "");
        setNegativePrompt(input.negativePrompt ?? "");
        setOverlayText(input.overlayText ?? "");
        const matchedPlatform = platforms.find((p) => p.label === input.platform);
        if (matchedPlatform) setId(matchedPlatform.id);
        if (input.useCase) setUseCase(input.useCase);
        if (input.aspectRatio) changeRatio(input.aspectRatio);
        if (input.style) setStyle(input.style);
        if (input.count && (counts as readonly number[]).includes(input.count)) {
          setCount(input.count as (typeof counts)[number]);
        }
        if (input.referenceImageUrl) {
          reference.use(input.referenceImageUrl);
        }
        toast.success("Reopened your original generation.");
      })
      .catch(() => toast.error("Couldn't load that creation."));
    void navigate({ to: "/image-studio", search: {}, replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.reedit]);

  const generateImageFn = useServerFn(generateImageAction);
  const createVariationFn = useServerFn(createImageVariationAction);
  const listProjectsFn = useServerFn(listProjects);
  const linkAssetToProjectFn = useServerFn(linkAssetToProject);

  const { data: projectOptions = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: () => listProjectsFn(),
  });

  const linkToProjectMutation = useMutation({
    mutationFn: (params: { assetId: string; projectId: string }) =>
      linkAssetToProjectFn({ data: params }),
    onSuccess: (_result, variables) => {
      const project = projectOptions.find((p) => p.id === variables.projectId);
      toast.success(project ? `Added to ${project.name}` : "Added to project");
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Couldn't add this image to the project.",
      );
    },
  });

  const generateMutation = useMutation({
    mutationFn: () =>
      generateImageFn({
        data: {
          prompt: prompt.trim(),
          count,
          aspectRatio: ratio,
          ...(style ? { style } : {}),
          ...(useCase ? { useCase } : {}),
          platform: platform.label,
          ...(reference.url ? { referenceImageUrl: reference.url } : {}),
          ...(overlayText.trim() ? { overlayText: overlayText.trim() } : {}),
        },
      }),
    onSuccess: (result) => {
      setImages(result.assets.map((a) => ({ id: a.id, url: a.url })));
      if (result.assets.length === 1) setSelected(result.assets[0]?.id ?? null);
      setStatus("done");
      queryClient.invalidateQueries({ queryKey: ["credit-balance"] });
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Couldn't generate images. Try again.");
      setStatus("idle");
    },
  });

  const variationMutation = useMutation({
    mutationFn: (sourceAssetId: string) =>
      createVariationFn({
        data: {
          sourceAssetId,
          aspectRatio: ratio,
          count: 1,
          ...(prompt.trim() ? { prompt: prompt.trim() } : {}),
        },
      }),
    onSuccess: (result) => {
      setImages(result.assets.map((a) => ({ id: a.id, url: a.url })));
      if (result.assets.length === 1) setSelected(result.assets[0]?.id ?? null);
      setStatus("done");
      queryClient.invalidateQueries({ queryKey: ["credit-balance"] });
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : "Couldn't create a variation. Try again.",
      );
      setStatus("done");
    },
  });

  function changePlatform(next: typeof id) {
    setId(next);
    // Keep the shape when the new platform supports it.
    const shapes = platforms.find((p) => p.id === next)?.aspectRatios ?? [];
    if (!shapes.includes(ratio)) changeRatio(shapes[0] ?? ratio);
  }

  function generate() {
    setStatus("generating");
    setImages([]);
    setSelected(null);
    generateMutation.mutate();
  }

  function createVariation(sourceAssetId: string) {
    setStatus("generating");
    setSelected(null);
    variationMutation.mutate(sourceAssetId);
  }

  /** Export size that matches a shape, so exporting never crops the picture. */
  function fitHeight(w: number, shape: string) {
    const [a, b] = shape.split(":").map(Number);
    return Math.round((w * (b ?? 1)) / (a ?? 1));
  }

  function changeRatio(shape: string) {
    setRatio(shape);
    if (lockAspect) setHeight(fitHeight(width, shape));
  }

  function resetAdjustments() {
    setExposure(0);
    setContrast(0);
    setSaturation(0);
    setWarmth(0);
    setShadows(0);
    setHighlights(0);
    setUpscale(false);
    setRemoveBackground(false);
  }

  // Edits are per-image -- switching selection (a new generation, or picking
  // a different variant) starts from a clean slate rather than silently
  // carrying over the previous image's shadows/highlights/upscale state.
  useEffect(() => {
    setShadows(0);
    setHighlights(0);
    setUpscale(false);
    setRemoveBackground(false);
  }, [selected]);

  const balance = planUnlimited ? undefined : creditAccount?.balance;
  const cannotAfford = (credits: number) => balance !== undefined && balance < credits;
  const selectedImage = images.find((i) => i.id === selected);
  const effectiveUpscale = upscale && canUpscale;
  const effectiveRemoveBackground = removeBackground && canRemoveBackground;
  const editedImageUrl = selectedImage
    ? applyImageEdits(selectedImage.url, {
        shadows,
        highlights,
        upscale: effectiveUpscale,
        removeBackground: effectiveRemoveBackground,
      })
    : undefined;

  useEffect(() => {
    if (!selectedImage || !editedImageUrl) return;
    setEditLoading(editedImageUrl !== selectedImage.url);
  }, [editedImageUrl, selectedImage]);

  // Live preview only (CSS filters on the on-screen frame) -- there's no
  // server-side image processing here, so this doesn't affect the exported
  // file. Real, visible feedback for the sliders rather than controls that
  // silently do nothing.
  const previewFilter = [
    `brightness(${1 + exposure / 100})`,
    `contrast(${1 + contrast / 100})`,
    `saturate(${1 + saturation / 100})`,
    warmth !== 0 ? `sepia(${Math.min(100, Math.abs(warmth))}%)` : "",
    warmth < 0 ? `hue-rotate(${warmth}deg)` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="space-y-8">
      <PagePanel title="Image options">
        <div className="space-y-5">
          <PlatformPicker value={id} onChange={changePlatform} />
          <Field label="Shape">
            <ChipGroup options={platform.aspectRatios} value={ratio} onChange={changeRatio} />
          </Field>
          <Field label="Style">
            <ChipGroup options={styles} value={style} onChange={setStyle} />
          </Field>
          <Field label="Use case">
            <ChipGroup options={useCases} value={useCase} onChange={setUseCase} />
          </Field>
          <Field label="How many">
            <ChipGroup
              options={counts.map(String)}
              value={String(count)}
              onChange={(v) => setCount(Number(v) as (typeof counts)[number])}
            />
            {count > imageBatchLimit ? (
              <p className="text-[13px] text-danger">
                Your plan allows up to {imageBatchLimit} at a time.
              </p>
            ) : null}
          </Field>
          <MoreOptions>
            <ReferenceImageField image={reference} enabled={canReferenceImage} />
            <Field label="Negative prompt">
              <Textarea
                aria-label="Negative prompt"
                value={negativePrompt}
                onChange={(e) => setNegativePrompt(e.target.value)}
                placeholder="Things to avoid: text, watermarks, extra limbs…"
                rows={3}
              />
            </Field>
          </MoreOptions>
        </div>
      </PagePanel>

      <header className="flex items-center justify-between gap-4">
        <h1 className="text-[28px] font-medium tracking-[-0.03em] sm:text-[32px]">Image Studio</h1>
        <PagePanelButton>
          <SlidersHorizontal />
          Options
        </PagePanelButton>
      </header>

      <Composer
        summary={[platform.label, ratio, style, useCase]}
        credits={imageCost(count)}
        balance={balance}
        busy={status === "generating"}
        disabled={!prompt.trim() || count > imageBatchLimit}
        action={count > 1 ? `Create ${count} images` : "Create image"}
        onGenerate={generate}
      >
        <label htmlFor="image-prompt" className="text-[13px] font-medium text-foreground">
          Describe the image
        </label>
        <Textarea
          id="image-prompt"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder="e.g. A quiet desk by a window at sunrise, soft light"
          className="mt-2 min-h-[92px] text-[16px] md:text-[16px]"
        />
        <Input
          aria-label="Exact text to overlay (optional)"
          value={overlayText}
          onChange={(e) => setOverlayText(e.target.value)}
          placeholder="Text to print on the image (optional), e.g. SALE 50% OFF"
          maxLength={120}
          className="mt-2"
        />
      </Composer>

      {status === "generating" ? (
        <div className="space-y-4">
          <GeneratingState label="Creating your images" />
          <div className={gridClass(count, ratio)}>
            {Array.from({ length: count }, (_, i) => (
              <WireLine key={i} className={`w-full ${aspectClass(ratio)}`} />
            ))}
          </div>
        </div>
      ) : images.length === 0 ? (
        <div className="grid items-start gap-8">
          <RecentWork
            feature="image-studio"
            operations={["image.generate", "image.variation"]}
            title="Recent images"
          />
          <PlatformTips platform={platform} />
        </div>
      ) : (
        <div className={studioSplit(images.length, ratio)}>
          <Results
            items={images.map((img, i) => ({ ...img, label: `Image ${i + 1}` }))}
            ratio={ratio}
            actions={
              <Button
                variant="outline"
                disabled={cannotAfford(imageCost(count))}
                onClick={generate}
                title={`${imageCost(count)} credits`}
              >
                <RefreshCw />
                Regenerate
              </Button>
            }
          >
            <div className={gridClass(images.length, ratio)}>
              {images.map((img, i) => (
                <OptionCard
                  key={img.id}
                  label={`Image ${i + 1}`}
                  selected={selected === img.id}
                  onSelect={() => setSelected(img.id)}
                  footer={
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button
                        variant="ghost"
                        disabled={cannotAfford(imageCost(1))}
                        onClick={() => createVariation(img.id)}
                      >
                        <Copy />
                        Create variation
                      </Button>
                      <CostHint credits={imageCost(1)} balance={balance} />
                    </div>
                  }
                >
                  <Frame ratio={ratio} url={img.url} onExpand={() => setLightboxUrl(img.url)} />
                </OptionCard>
              ))}
            </div>
          </Results>
          {selectedImage ? (
            <section>
              <SectionLabel>Edit</SectionLabel>
              <div className="grid items-start gap-6 rounded-3xl bg-surface p-4 sm:p-6 md:grid-cols-2">
                <Frame
                  ratio={ratio}
                  url={editedImageUrl ?? selectedImage.url}
                  filter={previewFilter}
                  loading={editLoading}
                  onLoad={() => setEditLoading(false)}
                  fit
                  className="mx-auto"
                />
                <div className="flex h-full flex-col gap-6">
                  <Tabs defaultValue="enhance">
                    <TabsList>
                      <TabsTrigger value="enhance">Enhance</TabsTrigger>
                      <TabsTrigger value="size">Size</TabsTrigger>
                      <TabsTrigger value="colour">Colour</TabsTrigger>
                    </TabsList>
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
                      <div className="flex min-h-11 items-center justify-between gap-3">
                        <span className="text-[13px] font-medium text-foreground">
                          AI upscale
                          <span className="block font-normal text-text-muted">
                            4x size. The first one takes a few seconds.
                          </span>
                        </span>
                        <PaidFeatureLock enabled={canUpscale} label="AI upscale">
                          <Switch
                            aria-label="AI upscale"
                            checked={effectiveUpscale}
                            onCheckedChange={setUpscale}
                            disabled={!canUpscale}
                          />
                        </PaidFeatureLock>
                      </div>
                      <PaidFeatureLock enabled={canRemoveBackground} label="Remove background">
                        <Button
                          variant={removeBackground ? "secondary" : "outline"}
                          aria-pressed={removeBackground}
                          disabled={!canRemoveBackground}
                          onClick={() => canRemoveBackground && setRemoveBackground((v) => !v)}
                        >
                          <Eraser />
                          {removeBackground ? "Background removed" : "Remove background"}
                        </Button>
                      </PaidFeatureLock>
                    </TabsContent>
                    <TabsContent value="size" className="mt-5 space-y-5">
                      <Field label="Crop">
                        <ChipGroup options={CROPS} value={ratio} onChange={changeRatio} />
                      </Field>
                      <div className="grid grid-cols-2 gap-4">
                        <Field label="Width">
                          <Input
                            aria-label="Width"
                            type="number"
                            value={width}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setWidth(v);
                              if (lockAspect) setHeight(fitHeight(v, ratio));
                            }}
                          />
                        </Field>
                        <Field label="Height">
                          <Input
                            aria-label="Height"
                            type="number"
                            value={height}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              setHeight(v);
                              if (lockAspect)
                                setWidth(fitHeight(v, ratio.split(":").reverse().join(":")));
                            }}
                          />
                        </Field>
                      </div>
                      <label className="flex min-h-11 items-center justify-between text-[13px] font-medium">
                        Lock aspect ratio
                        <Switch checked={lockAspect} onCheckedChange={setLockAspect} />
                      </label>
                    </TabsContent>
                    <TabsContent value="colour" className="mt-5 space-y-5">
                      <p className="text-[13px] text-text-muted">
                        A preview on this screen only. The exported file keeps its original colours.
                      </p>
                      <div className="grid grid-cols-2 gap-5">
                        <Field label={`Exposure: ${exposure}`}>
                          <Slider
                            aria-label="Exposure"
                            value={[exposure]}
                            min={-50}
                            max={50}
                            onValueChange={([v]) => setExposure(v ?? exposure)}
                          />
                        </Field>
                        <Field label={`Contrast: ${contrast}`}>
                          <Slider
                            aria-label="Contrast"
                            value={[contrast]}
                            min={-50}
                            max={50}
                            onValueChange={([v]) => setContrast(v ?? contrast)}
                          />
                        </Field>
                        <Field label={`Saturation: ${saturation}`}>
                          <Slider
                            aria-label="Saturation"
                            value={[saturation]}
                            min={-50}
                            max={50}
                            onValueChange={([v]) => setSaturation(v ?? saturation)}
                          />
                        </Field>
                        <Field label={`Warmth: ${warmth}`}>
                          <Slider
                            aria-label="Warmth"
                            value={[warmth]}
                            min={-50}
                            max={50}
                            onValueChange={([v]) => setWarmth(v ?? warmth)}
                          />
                        </Field>
                      </div>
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
                        {["png", "jpg", "webp"].map((format) => (
                          <DropdownMenuItem
                            key={format}
                            onClick={() => {
                              const a = document.createElement("a");
                              a.href = toExportUrl(editedImageUrl ?? selectedImage.url, {
                                format,
                                width,
                                height,
                              });
                              a.click();
                            }}
                          >
                            {format.toUpperCase()}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <ContextActions
                      actions={[
                        {
                          label: "Use as thumbnail",
                          icon: Wand2,
                          onClick: () =>
                            navigate({
                              to: "/thumbnail-studio",
                              search: { referenceImageUrl: editedImageUrl ?? selectedImage.url },
                            }),
                        },
                      ]}
                    />
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="secondary">
                          <FolderKanban />
                          Add to project
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-56 space-y-1 p-2">
                        {projectOptions.length === 0 ? (
                          <p className="px-2 py-1.5 text-[13px] text-text-muted">
                            No projects yet.{" "}
                            <button
                              type="button"
                              className="text-accent-brand hover:underline"
                              onClick={() => navigate({ to: "/projects" })}
                            >
                              Create one
                            </button>
                          </p>
                        ) : (
                          projectOptions.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              disabled={linkToProjectMutation.isPending}
                              onClick={() =>
                                linkToProjectMutation.mutate({
                                  assetId: selectedImage.id,
                                  projectId: p.id,
                                })
                              }
                              className="block min-h-10 w-full rounded-xl px-3 text-left text-[13px] hover:bg-surface-2 disabled:opacity-50"
                            >
                              {p.name}
                            </button>
                          ))
                        )}
                      </PopoverContent>
                    </Popover>
                    <Button variant="ghost" className="ml-auto" onClick={resetAdjustments}>
                      <RotateCcw />
                      Reset all
                    </Button>
                  </div>
                </div>
              </div>
            </section>
          ) : (
            <p className="rounded-3xl bg-surface p-5 text-[14px] text-text-muted">
              Select an image to edit or export it.
            </p>
          )}
        </div>
      )}

      <ImageLightbox url={lightboxUrl} onOpenChange={(open) => !open && setLightboxUrl(null)} />
    </div>
  );
}

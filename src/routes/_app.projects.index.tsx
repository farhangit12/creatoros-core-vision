import { useMemo, useState, type CSSProperties } from "react";
import { allPages } from "@/lib/all-pages";
import { ConfirmDelete, type DeleteRequest } from "@/components/app/confirm-delete";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { formatDistanceToNow } from "date-fns";
import {
  FolderKanban,
  Plus,
  Search,
  Star,
  MoreHorizontal,
  LayoutGrid,
  List,
  Copy,
  Archive,
  Trash2,
  FolderOpen,
  ChevronDown,
  SlidersHorizontal,
  AlertTriangle,
} from "lucide-react";
import { PageHeader, SectionLabel, EmptyState } from "@/components/app/primitives";
import { StatusPill, WireLine, type StateTone } from "@/components/app/studio-kit";
import { Segmented } from "@/components/app/segmented";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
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
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  createProject,
  deleteProject,
  duplicateProject,
  listProjects,
  setProjectArchived,
  toggleProjectFavourite,
  type ProjectRecord,
} from "@/lib/server/projects";

export const Route = createFileRoute("/_app/projects/")({
  head: () => ({
    meta: [
      { title: "Projects — CreatorOS AI" },
      {
        name: "description",
        content: "Everything you are working on, in one place.",
      },
      { property: "og:title", content: "Projects — CreatorOS AI" },
      {
        property: "og:description",
        content: "Everything you are working on, in one place.",
      },
    ],
  }),
  component: ProjectsPage,
});

type ProjectStatus = "Idea" | "In progress" | "Review" | "Published" | "Archived";

const statusTone: Record<ProjectStatus, StateTone> = {
  Idea: "neutral",
  "In progress": "accent",
  Review: "warning",
  Published: "success",
  Archived: "neutral",
};

const coverPatterns = ["Solid", "Diagonal", "Grid", "Dotted"];
const coverColors = [
  { id: "blue", className: "bg-accent-tint" },
  { id: "zinc", className: "bg-surface-3" },
  { id: "warn", className: "bg-warning/10" },
  { id: "ok", className: "bg-success/10" },
];

const templates = ["Blank", "YouTube series", "Brand campaign", "Product launch", "Weekly shorts"];

function coverPatternStyle(pattern: string | null | undefined): CSSProperties | undefined {
  switch (pattern) {
    case "Diagonal":
      return {
        backgroundImage:
          "repeating-linear-gradient(45deg, currentColor 0, currentColor 1px, transparent 1px, transparent 10px)",
        opacity: 0.25,
      };
    case "Grid":
      return {
        backgroundImage:
          "linear-gradient(currentColor 1px, transparent 1px), linear-gradient(90deg, currentColor 1px, transparent 1px)",
        backgroundSize: "14px 14px",
        opacity: 0.2,
      };
    case "Dotted":
      return {
        backgroundImage: "radial-gradient(currentColor 1px, transparent 1.5px)",
        backgroundSize: "10px 10px",
        opacity: 0.3,
      };
    default:
      return undefined;
  }
}

const PROJECTS_QUERY_KEY = ["projects"] as const;

function lastModifiedLabel(date: Date) {
  return formatDistanceToNow(date, { addSuffix: true });
}

type SortKey = "modified" | "name" | "status" | "progress";

function ProjectsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const listProjectsFn = useServerFn(listProjects);
  const createProjectFn = useServerFn(createProject);
  const toggleFavouriteFn = useServerFn(toggleProjectFavourite);
  const setArchivedFn = useServerFn(setProjectArchived);
  const duplicateProjectFn = useServerFn(duplicateProject);
  const deleteProjectFn = useServerFn(deleteProject);

  const {
    data: projects = [],
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: PROJECTS_QUERY_KEY,
    queryFn: () => allPages((offset) => listProjectsFn({ data: { offset } })),
  });

  function invalidateProjectData() {
    queryClient.invalidateQueries({ queryKey: PROJECTS_QUERY_KEY });
    queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
  }

  const toggleFavouriteMutation = useMutation({
    mutationFn: (id: string) => toggleFavouriteFn({ data: { id } }),
    onSuccess: invalidateProjectData,
    onError: () => toast.error("Couldn't update favourite. Try again."),
  });

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: string; archived: boolean }) =>
      setArchivedFn({ data: { id, archived } }),
    onSuccess: invalidateProjectData,
    onError: () => toast.error("Couldn't update the project. Try again."),
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => duplicateProjectFn({ data: { id } }),
    onSuccess: (created) => {
      invalidateProjectData();
      toast.success("Project duplicated", { description: created.name });
    },
    onError: () => toast.error("Couldn't duplicate the project. Try again."),
  });

  const [deleteRequest, setDeleteRequest] = useState<DeleteRequest | null>(null);
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteProjectFn({ data: { id } }),
    onSuccess: () => {
      invalidateProjectData();
      toast("Project deleted");
    },
    onError: () => toast.error("Couldn't delete the project. Try again."),
  });

  const createMutation = useMutation({
    mutationFn: (input: Parameters<typeof createProjectFn>[0]) => createProjectFn(input),
    onSuccess: (created) => {
      invalidateProjectData();
      setCreateOpen(false);
      setNewName("");
      setNewDescription("");
      setNewTags("");
      setNewCover(coverColors[0]!.id);
      setNewPattern(coverPatterns[0]!);
      setNewTemplate(templates[0]!);
      toast.success("Project created", {
        description: `${created.name} · ${newPattern} cover`,
      });
    },
    onError: () => toast.error("Couldn't create the project. Try again."),
  });

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("modified");
  const [filter, setFilter] = useState<"all" | "favourites" | "archived">("all");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [showArchived, setShowArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newCover, setNewCover] = useState(coverColors[0]!.id);
  const [newPattern, setNewPattern] = useState(coverPatterns[0]!);
  const [newTags, setNewTags] = useState("");
  const [newTemplate, setNewTemplate] = useState(templates[0]!);

  const active = projects.filter((p) => !p.archived);
  const archived = projects.filter((p) => p.archived);

  const filtered = useMemo(() => {
    let list = filter === "archived" ? archived : active;
    if (filter === "favourites") list = list.filter((p) => p.favourite);
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) => p.name.toLowerCase().includes(q) || p.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }
    const sorted = [...list];
    if (sort === "name") sorted.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === "status") sorted.sort((a, b) => a.status.localeCompare(b.status));
    if (sort === "progress") sorted.sort((a, b) => b.progress - a.progress);
    return sorted;
  }, [active, archived, filter, search, sort]);

  function toggleFavourite(id: string) {
    toggleFavouriteMutation.mutate(id);
  }

  function duplicateProjectAction(id: string) {
    duplicateMutation.mutate(id);
  }

  function archiveProject(id: string, currentlyArchived: boolean) {
    archiveMutation.mutate({ id, archived: !currentlyArchived });
    toast("Project archive status updated");
  }

  function deleteProjectAction(project: { id: string; name: string }) {
    setDeleteRequest({
      title: `Delete "${project.name}"?`,
      description:
        "Its scripts, images, thumbnails, files, chats and planned content stay in your workspace. The project and its activity history are removed for good.",
      onConfirm: () => deleteMutation.mutate(project.id),
    });
  }

  function handleCreate() {
    if (!newName.trim()) {
      toast.error("Give the project a name first");
      return;
    }
    const cover =
      coverColors.find((c) => c.id === newCover)?.className ?? coverColors[0]!.className;
    createMutation.mutate({
      data: {
        name: newName.trim(),
        description: newDescription.trim() || undefined,
        tags: newTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        cover,
        coverPattern: newPattern,
        template: newTemplate,
      },
    });
  }

  return (
    <div className="space-y-8">
      <PageHeader
        title="Projects"
        description="Everything you are working on, in one place."
        actions={
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5">
                <Plus className="size-4" />
                Create project
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader>
                <DialogTitle>Create project</DialogTitle>
                <DialogDescription>
                  Set up a workspace for a new deliverable or campaign.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label className="text-[12px] text-text-muted">Name</Label>
                  <Input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Autumn Campaign"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="text-[12px] text-text-muted">Description</Label>
                  <Textarea
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    placeholder="What is this project for?"
                    rows={3}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-[12px] text-text-muted">Cover colour</Label>
                    <div className="flex gap-2">
                      {coverColors.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setNewCover(c.id)}
                          aria-pressed={newCover === c.id}
                          aria-label={`Cover colour: ${c.id}`}
                          className={cn(
                            "size-8 rounded-lg border",
                            c.className,
                            newCover === c.id ? "border-accent-brand" : "border-border",
                          )}
                        />
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[12px] text-text-muted">Cover pattern</Label>
                    <Select value={newPattern} onValueChange={setNewPattern}>
                      <SelectTrigger aria-label="Cover pattern">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {coverPatterns.map((p) => (
                          <SelectItem key={p} value={p}>
                            {p}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-[12px] text-text-muted">Tags</Label>
                    <Input
                      value={newTags}
                      onChange={(e) => setNewTags(e.target.value)}
                      placeholder="comma, separated"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-[12px] text-text-muted">Template</Label>
                    <Select value={newTemplate} onValueChange={setNewTemplate}>
                      <SelectTrigger aria-label="Template">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {templates.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button
                  variant="ghost"
                  onClick={() => setCreateOpen(false)}
                  disabled={createMutation.isPending}
                >
                  Cancel
                </Button>
                <Button onClick={handleCreate} disabled={createMutation.isPending}>
                  {createMutation.isPending ? "Creating…" : "Create project"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="relative min-w-0 flex-1 max-sm:basis-[calc(100%-116px)] sm:min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects or tags…"
            className="pl-9"
          />
        </div>
        <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
          <SelectTrigger
            aria-label="Sort by"
            className="w-[calc(50%-4px)] max-sm:order-2 sm:w-[180px]"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="modified">Last modified</SelectItem>
            <SelectItem value="name">Name</SelectItem>
            <SelectItem value="status">Status</SelectItem>
            <SelectItem value="progress">Progress</SelectItem>
          </SelectContent>
        </Select>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 max-sm:order-2 max-sm:w-[calc(50%-4px)] max-sm:justify-between"
            >
              <SlidersHorizontal className="size-3.5 max-sm:hidden" />
              {filter === "all"
                ? "All projects"
                : filter === "favourites"
                  ? "Favourites"
                  : "Archived"}
              <ChevronDown className="size-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setFilter("all")}>All projects</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setFilter("favourites")}>Favourites</DropdownMenuItem>
            <DropdownMenuItem onClick={() => setFilter("archived")}>Archived</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Segmented
          iconOnly
          className="max-sm:order-1"
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "grid", label: "Grid view", icon: LayoutGrid },
            { value: "list", label: "List view", icon: List },
          ]}
        />
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className="flex flex-col gap-3 rounded-3xl bg-surface p-4">
              <WireLine className="h-24 rounded-lg" />
              <WireLine className="h-4 w-2/3" />
              <WireLine className="h-3 w-1/3" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <EmptyState
          icon={AlertTriangle}
          title="Couldn't load your projects"
          description="Something went wrong reaching the server. Try again."
          action={
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={projects.length === 0 ? "No projects yet" : "No projects match"}
          description={
            projects.length === 0
              ? "A project keeps the scripts, pictures, files and chats for one idea together."
              : "Try a different search or clear the filters."
          }
          action={
            projects.length === 0 ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                Create project
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                Clear filters
              </Button>
            )
          }
        />
      ) : view === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              onOpen={() => navigate({ to: "/projects/$projectId", params: { projectId: p.id } })}
              onToggleFavourite={() => toggleFavourite(p.id)}
              onDuplicate={() => duplicateProjectAction(p.id)}
              onArchive={() => archiveProject(p.id, p.archived)}
              onDelete={() => deleteProjectAction(p)}
            />
          ))}
        </div>
      ) : (
        <div className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
          {filtered.map((p) => (
            <ProjectRow
              key={p.id}
              project={p}
              onOpen={() => navigate({ to: "/projects/$projectId", params: { projectId: p.id } })}
              onToggleFavourite={() => toggleFavourite(p.id)}
              onDuplicate={() => duplicateProjectAction(p.id)}
              onArchive={() => archiveProject(p.id, p.archived)}
              onDelete={() => deleteProjectAction(p)}
            />
          ))}
        </div>
      )}

      {filter === "all" && archived.length > 0 ? (
        <section>
          <SectionLabel
            aside={
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-text-muted"
                onClick={() => setShowArchived((v) => !v)}
              >
                <ChevronDown
                  className={cn("size-3.5 transition-transform", showArchived && "rotate-180")}
                />
                {showArchived ? "Hide" : "Show"} {archived.length}
              </Button>
            }
          >
            Archived
          </SectionLabel>
          {showArchived ? (
            <div className="divide-y divide-border-subtle overflow-hidden rounded-3xl bg-surface">
              {archived.map((p) => (
                <ProjectRow
                  key={p.id}
                  project={p}
                  onOpen={() =>
                    navigate({ to: "/projects/$projectId", params: { projectId: p.id } })
                  }
                  onToggleFavourite={() => toggleFavourite(p.id)}
                  onDuplicate={() => duplicateProjectAction(p.id)}
                  onArchive={() => archiveProject(p.id, p.archived)}
                  onDelete={() => deleteProjectAction(p)}
                />
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <ConfirmDelete request={deleteRequest} onClose={() => setDeleteRequest(null)} />
    </div>
  );
}

function ProjectActionsMenu({
  onOpen,
  onDuplicate,
  onFavourite,
  onArchive,
  onDelete,
  favourite,
  archived,
}: {
  onOpen: () => void;
  onDuplicate: () => void;
  onFavourite: () => void;
  onArchive: () => void;
  onDelete: () => void;
  favourite: boolean;
  archived: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Project options"
          className="size-7 text-text-muted hover:text-foreground"
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={onOpen}>
          <FolderOpen className="size-3.5" /> Open
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onDuplicate}>
          <Copy className="size-3.5" /> Duplicate
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onFavourite}>
          <Star className="size-3.5" /> {favourite ? "Unfavourite" : "Favourite"}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onArchive}>
          <Archive className="size-3.5" /> {archived ? "Unarchive" : "Archive"}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-danger focus:text-danger" onClick={onDelete}>
          <Trash2 className="size-3.5" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ProjectCard({
  project,
  onOpen,
  onToggleFavourite,
  onDuplicate,
  onArchive,
  onDelete,
}: {
  project: ProjectRecord;
  onOpen: () => void;
  onToggleFavourite: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  return (
    <Link
      to="/projects/$projectId"
      params={{ projectId: project.id }}
      className="group flex flex-col overflow-hidden rounded-3xl bg-surface transition-colors duration-150 hover:bg-surface-3"
    >
      <div className={cn("relative h-20 overflow-hidden", project.cover ?? "bg-surface-3")}>
        {project.coverPattern ? (
          <div
            aria-hidden
            className="absolute inset-0 text-foreground"
            style={coverPatternStyle(project.coverPattern)}
          />
        ) : null}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            onToggleFavourite();
          }}
          aria-label={
            project.favourite ? `Unfavourite ${project.name}` : `Favourite ${project.name}`
          }
          aria-pressed={project.favourite}
          className="absolute right-2 top-2 grid size-9 cursor-pointer place-items-center rounded-full bg-popover text-text-muted hover:text-warning pointer-coarse:size-11"
        >
          <Star className={cn("size-3.5", project.favourite && "fill-warning text-warning")} />
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 text-[15px] font-medium leading-snug text-foreground">
            {project.name}
          </p>
          <div onClick={(e) => e.preventDefault()}>
            <ProjectActionsMenu
              onOpen={onOpen}
              onDuplicate={onDuplicate}
              onFavourite={onToggleFavourite}
              onArchive={onArchive}
              onDelete={onDelete}
              favourite={project.favourite}
              archived={project.archived}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill tone={statusTone[project.status as ProjectStatus]}>
            {project.status}
          </StatusPill>
          <span className="text-[12px] text-text-muted">
            {lastModifiedLabel(project.updatedAt)}
          </span>
        </div>
        <div className="mt-auto flex items-center gap-3">
          <Progress
            aria-label={`${project.name} progress`}
            value={project.progress}
            className="h-1.5"
          />
          <p className="shrink-0 text-[12px] tabular-nums text-text-muted">{project.progress}%</p>
        </div>
        {project.tags.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {project.tags.map((t) => (
              <Badge
                key={t}
                variant="secondary"
                className="bg-surface-2 text-[12px] font-normal text-text-muted"
              >
                {t}
              </Badge>
            ))}
          </div>
        ) : null}
      </div>
    </Link>
  );
}

function ProjectRow({
  project,
  onOpen,
  onToggleFavourite,
  onDuplicate,
  onArchive,
  onDelete,
}: {
  project: ProjectRecord;
  onOpen: () => void;
  onToggleFavourite: () => void;
  onDuplicate: () => void;
  onArchive: () => void;
  onDelete: () => void;
}) {
  return (
    <Link
      to="/projects/$projectId"
      params={{ projectId: project.id }}
      className="flex items-center gap-4 px-4 py-3 transition-colors duration-150 hover:bg-surface-2"
    >
      <div className={cn("size-9 shrink-0 rounded-lg", project.cover ?? "bg-surface-3")} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-foreground">{project.name}</p>
        <p className="truncate text-[12px] text-text-muted">
          {project.description || "No description yet."}
        </p>
      </div>
      <div className="hidden w-32 sm:block">
        <Progress
          aria-label={`${project.name} progress`}
          value={project.progress}
          className="h-1.5"
        />
      </div>
      <StatusPill
        tone={statusTone[project.status as ProjectStatus]}
        className="hidden sm:inline-flex"
      >
        {project.status}
      </StatusPill>
      <span className="hidden w-24 shrink-0 text-[12px] text-text-muted md:block">
        {lastModifiedLabel(project.updatedAt)}
      </span>
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          onToggleFavourite();
        }}
        aria-label={project.favourite ? `Unfavourite ${project.name}` : `Favourite ${project.name}`}
        aria-pressed={project.favourite}
        className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl text-text-muted hover:text-warning pointer-coarse:size-11"
      >
        <Star className={cn("size-3.5", project.favourite && "fill-warning text-warning")} />
      </button>
      <div onClick={(e) => e.preventDefault()}>
        <ProjectActionsMenu
          onOpen={onOpen}
          onDuplicate={onDuplicate}
          onFavourite={onToggleFavourite}
          onArchive={onArchive}
          onDelete={onDelete}
          favourite={project.favourite}
          archived={project.archived}
        />
      </div>
    </Link>
  );
}

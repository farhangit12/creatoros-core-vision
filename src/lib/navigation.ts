import type { LinkProps } from "@tanstack/react-router";
import {
  BarChart3,
  Bot,
  Brain,
  CalendarRange,
  CreditCard,
  Database,
  Files,
  FileText,
  FolderKanban,
  GalleryThumbnails,
  Gauge,
  History,
  Image as ImageIcon,
  House,
  MessagesSquare,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  to: LinkProps["to"] & string;
  icon: LucideIcon;
};

/** Places to create: the dock on every page but Home, and the top of the phone sheet. The address of Home
 * stays /dashboard, so saved links keep working. */
export const launcherItems: readonly NavItem[] = [
  { label: "Home", to: "/dashboard", icon: House },
  { label: "AI Chat", to: "/chat", icon: MessagesSquare },
  { label: "Script Studio", to: "/script-studio", icon: FileText },
  { label: "Image Studio", to: "/image-studio", icon: ImageIcon },
  { label: "Thumbnail Studio", to: "/thumbnail-studio", icon: GalleryThumbnails },
  { label: "AI Memory", to: "/ai-memory", icon: Brain },
  { label: "Analytics", to: "/analytics", icon: BarChart3 },
];

/** Places where work is kept: the left panel. */
export const panelGroups: readonly (readonly NavItem[])[] = [
  [
    { label: "Projects", to: "/projects", icon: FolderKanban },
    { label: "Files", to: "/files", icon: Files },
    { label: "Content Planner", to: "/content-planner", icon: CalendarRange },
    { label: "Library", to: "/library", icon: History },
  ],
  [
    { label: "Knowledge Base", to: "/knowledge-base", icon: Database },
    { label: "Agents", to: "/agents", icon: Bot },
  ],
];

export const panelFooter: readonly NavItem[] = [
  { label: "AI usage & credits", to: "/ai-usage", icon: Gauge },
  { label: "Billing", to: "/billing", icon: CreditCard },
  { label: "Settings", to: "/settings", icon: Settings },
];

const labels = new Map<string, string>(
  [...launcherItems, ...panelGroups.flat(), ...panelFooter]
    .map((item): [string, string] => [item.to, item.label])
    .concat([
      ["/profile", "Profile"],
      ["/notifications", "Notifications"],
    ]),
);

/** Page name for the phone top bar. Pages inside a section use the section's name. */
export function pageLabel(pathname: string): string {
  return labels.get(pathname) ?? labels.get(`/${pathname.split("/")[1]}`) ?? "Cognition AI";
}

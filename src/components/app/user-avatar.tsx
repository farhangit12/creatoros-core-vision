import { useSession } from "@/lib/auth-client";
import { toAvatarUrl } from "@/lib/files";

function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export function UserAvatar() {
  const { data: session } = useSession();
  const user = session?.user;
  return (
    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-accent-tint text-[12px] font-medium text-accent-brand">
      {user?.image ? (
        <img src={toAvatarUrl(user.image, 64)} alt="" className="size-full object-cover" />
      ) : user ? (
        initialsFor(user.name)
      ) : (
        "…"
      )}
    </span>
  );
}

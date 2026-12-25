import { useState } from "react";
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

/** Fills its box with the person's picture, or their initials when there is none or it can't be loaded. */
export function PersonPicture({
  name,
  image,
  size,
}: {
  name: string;
  image: string | null | undefined;
  size: number;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!image || failed === image) return <>{initialsFor(name)}</>;
  return (
    <img
      src={toAvatarUrl(image, size)}
      alt=""
      referrerPolicy="no-referrer"
      onError={() => setFailed(image)}
      className="size-full object-cover"
    />
  );
}

export function UserAvatar() {
  const { data: session } = useSession();
  const user = session?.user;
  return (
    <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-accent-tint text-[12px] font-medium text-accent-brand">
      {user ? <PersonPicture name={user.name} image={user.image} size={64} /> : "…"}
    </span>
  );
}

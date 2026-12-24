import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { aiAssets } from "@/db/schema";
import { auth } from "@/lib/auth";
import { planOf } from "@/lib/credits";
import { editSteps } from "@/lib/image-edit-transforms";
import { hasFeature } from "@/lib/plan-features";
import { getOrInitCreditAccount } from "@/lib/server/credits";
import { signedPictureUrl } from "@/lib/server/files-storage";

const flag = z.enum(["true", "false"]).transform((v) => v === "true");
const side = z.coerce.number().int().min(1).max(8192);

const querySchema = z
  .object({
    id: z.string().min(1).max(100),
    shadows: z.coerce.number().int().min(0).max(100),
    highlights: z.coerce.number().int().min(-50).max(50),
    upscale: flag,
    removeBackground: flag,
    format: z.enum(["png", "jpg", "webp"]).optional(),
    download: flag.optional(),
    width: side.optional(),
    height: side.optional(),
  })
  .strict();

const refuse = (status: number, message: string) =>
  new Response(message, { status, headers: { "Cache-Control": "no-store" } });

/** GET /api/picture: sends the browser to a signed, edited version of the user's own picture, if their plan
 * includes the edit. */
export async function handlePicture(request: Request): Promise<Response> {
  if (request.method !== "GET") return refuse(405, "Method not allowed.");
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return refuse(401, "Not authenticated.");
  const query = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return refuse(400, "Invalid request.");
  const { id, format, download, width, height, ...edits } = query.data;

  const userId = session.user.id;
  const [picture] = await db
    .select({ url: aiAssets.url, type: aiAssets.assetType })
    .from(aiAssets)
    .where(and(eq(aiAssets.id, id), eq(aiAssets.userId, userId)));
  if (!picture) return refuse(404, "Picture not found.");

  const plan = planOf((await getOrInitCreditAccount(userId)).planId).id;
  const studio = picture.type === "thumbnail" ? "thumbnail" : "image";
  if (
    (edits.upscale && !hasFeature(plan, `${studio}.upscale`)) ||
    (edits.removeBackground && !hasFeature(plan, `${studio}.removeBackground`))
  ) {
    return refuse(403, "Your plan doesn't include this edit.");
  }

  const size = width && height ? { width, height } : null;
  const steps = editSteps(edits, format && { format, size, download: download ?? false });
  return new Response(null, {
    status: 302,
    headers: {
      Location: signedPictureUrl(picture.url, steps),
      "Cache-Control": "private, max-age=300",
    },
  });
}

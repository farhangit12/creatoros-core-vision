import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ upload: vi.fn() }));
vi.mock("@/lib/server/files-storage", () => ({
  isOwnCloudinaryUrl: () => true,
  uploadImageToCloudinary: h.upload,
}));
import { cloudflareImageProvider } from "./cloudflare";

const request = {
  operation: "image.generate",
  model: "m",
  prompt: "a desk",
  count: 1,
  aspectRatio: "1:1",
} as const;
const fetched: string[] = [];
const forms: FormData[] = [];
beforeEach(() => {
  fetched.length = 0;
  forms.length = 0;
  vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "a");
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "t");
  h.upload.mockResolvedValue({ url: "https://res.test/c/image/upload/v2/new.jpg", width: 0 });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    fetched.push(url);
    if (init.body instanceof FormData) forms.push(init.body);
    return url.includes("res.test")
      ? new Response("bytes")
      : Response.json({ success: true, result: { image: "aGk=" } });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("makes a full-size picture from a draft without showing the model the printed text", async () => {
  const { assets } = await cloudflareImageProvider.generate({
    operation: "image.variation",
    model: "m",
    prompt: "a desk",
    count: 1,
    aspectRatio: "1:1",
    sourceAssetUrl: "https://res.test/c/image/upload/l_text:Arial_64_bold:SALE,co_white/v1/old.jpg",
  });
  expect(fetched[0]).toBe("https://res.test/c/image/upload/v1/old.jpg");
  expect(assets[0]?.url).toBe(
    "https://res.test/c/image/upload/l_text:Arial_64_bold:SALE,co_white/v2/new.jpg",
  );
  expect(forms[0]?.get("width")).toBe("1024");
});

it("makes drafts at 512 px", async () => {
  await cloudflareImageProvider.generate({
    operation: "image.generate",
    model: "m",
    prompt: "a desk",
    count: 2,
    aspectRatio: "16:9",
    quality: "draft",
  });
  expect(forms).toHaveLength(2);
  expect([forms[0]?.get("width"), forms[0]?.get("height")]).toEqual(["512", "288"]);
});

it("waits and tries again when the image service is busy", async () => {
  vi.useFakeTimers();
  let calls = 0;
  vi.stubGlobal("fetch", async () =>
    ++calls === 1
      ? Response.json(
          { success: false, errors: [{ message: "Capacity exceeded" }] },
          { status: 429 },
        )
      : Response.json({ success: true, result: { image: "aGk=" } }),
  );
  const made = cloudflareImageProvider.generate(request);
  await vi.advanceTimersByTimeAsync(5_000);
  expect((await made).assets).toHaveLength(1);
  expect(calls).toBe(2);
  vi.useRealTimers();
});

it("says so, without waiting, when today's allowance is used up", async () => {
  const fetchMock = vi.fn(async () =>
    Response.json(
      { success: false, errors: [{ message: "you have used up your daily free allocation" }] },
      { status: 429 },
    ),
  );
  vi.stubGlobal("fetch", fetchMock);
  await expect(cloudflareImageProvider.generate(request)).rejects.toThrow("Try again tomorrow");
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isOwnCloudinaryUrl, isUploadIn, signedPictureUrl, uploadFolder } from "./files-storage";

describe("isOwnCloudinaryUrl (SSRF guard)", () => {
  const prev = process.env["CLOUDINARY_CLOUD_NAME"];
  beforeEach(() => {
    process.env["CLOUDINARY_CLOUD_NAME"] = "democloud";
  });
  afterEach(() => {
    if (prev === undefined) delete process.env["CLOUDINARY_CLOUD_NAME"];
    else process.env["CLOUDINARY_CLOUD_NAME"] = prev;
  });

  it("accepts our own https Cloudinary files", () => {
    expect(isOwnCloudinaryUrl("https://res.cloudinary.com/democloud/raw/upload/a.pdf")).toBe(true);
  });

  it.each([
    "http://res.cloudinary.com/democloud/raw/upload/a.pdf",
    "https://res.cloudinary.com/othercloud/raw/upload/a.pdf",
    "https://evil.com/res.cloudinary.com/democloud/a.pdf",
    "https://res.cloudinary.com.evil.com/democloud/a.pdf",
    "http://169.254.169.254/latest/meta-data/",
    "not a url",
  ])("rejects %s", (url) => {
    expect(isOwnCloudinaryUrl(url)).toBe(false);
  });

  it("rejects everything when the cloud name is unset", () => {
    delete process.env["CLOUDINARY_CLOUD_NAME"];
    expect(isOwnCloudinaryUrl("https://res.cloudinary.com/democloud/a.pdf")).toBe(false);
  });

  it("isUploadIn only accepts the user's own folder", () => {
    const mine = uploadFolder("files", "me");
    const base = "https://res.cloudinary.com/democloud/raw/upload";
    expect(isUploadIn(mine, `${base}/v1/creatoros-files/me/a.pdf`)).toBe(true);
    expect(isUploadIn(mine, `${base}/v1/creatoros-files/victim/a.pdf`)).toBe(false);
    expect(isUploadIn(mine, `${base}/v1/creatoros-files/me2/a.pdf`)).toBe(false);
    // The delete call uses the part after the LAST version segment, so that part is what must match.
    expect(isUploadIn(mine, `${base}/v1/creatoros-files/me/v2/creatoros-files/victim/a.pdf`)).toBe(
      false,
    );
    expect(isUploadIn(mine, "https://evil.com/raw/upload/v1/creatoros-files/me/a.pdf")).toBe(false);
  });
});

describe("signedPictureUrl", () => {
  const base = "https://res.cloudinary.com/democloud/image/upload";
  const names = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"] as const;
  const prev = names.map((name) => process.env[name]);
  beforeEach(() => {
    process.env["CLOUDINARY_CLOUD_NAME"] = "democloud";
    process.env["CLOUDINARY_API_KEY"] = "k";
    process.env["CLOUDINARY_API_SECRET"] = "test-secret";
  });
  afterEach(() =>
    names.forEach((name, i) => {
      if (prev[i] === undefined) delete process.env[name];
      else process.env[name] = prev[i];
    }),
  );

  // Expected signatures were made with Cloudinary's official Node SDK.
  it("matches Cloudinary's own SDK", () => {
    expect(signedPictureUrl(`${base}/v123/creatoros-ai/abc.jpg`, "e_upscale/e_gamma:-10")).toBe(
      `${base}/s--ynMOF5GG--/e_upscale/e_gamma:-10/v123/creatoros-ai/abc.jpg`,
    );
  });

  it("keeps the text already printed on a picture, and replaces an old signature", () => {
    const text = "l_text:Arial_64_bold:Hello%20world%2C%20hi,co_white";
    const steps = "f_png,w_10,h_20,c_fill,fl_attachment/e_background_removal/f_png";
    const signed = `${base}/s--x5VhOfA---/${steps}/${text}/v123/creatoros-ai/abc.jpg`;
    expect(signedPictureUrl(`${base}/${text}/v123/creatoros-ai/abc.jpg`, steps)).toBe(signed);
    expect(signedPictureUrl(signed, "")).toBe(signed);
  });

  it("refuses an address that is not a Cloudinary picture", () => {
    expect(() => signedPictureUrl("https://evil.com/image/upload/v1/a.jpg", "e_upscale")).toThrow();
  });
});

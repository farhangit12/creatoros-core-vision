import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isOwnCloudinaryUrl } from "./files-storage";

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
});

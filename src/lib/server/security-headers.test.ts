import { describe, expect, it } from "vitest";
import { applySecurityHeaders } from "./security-headers";

describe("applySecurityHeaders", () => {
  it("sets the hardening headers without changing the body or status", async () => {
    const res = await applySecurityHeaders(new Response("ok", { status: 201 }), "abc");
    expect(res.status).toBe(201);
    expect(await res.text()).toBe("ok");
    const csp = res.headers.get("Content-Security-Policy") ?? "";
    expect(csp).toContain("object-src 'none'");
    if (!import.meta.env.DEV) expect(csp).toMatch(/script-src 'self' 'nonce-abc'(;| https)/);
    expect(csp).toMatch(/img-src [^;]*https:\/\/lh3\.googleusercontent\.com/); // Google profile pictures
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin-allow-popups");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
  });
});

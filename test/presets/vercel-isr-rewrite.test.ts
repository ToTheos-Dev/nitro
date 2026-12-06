import { resolve } from "pathe";
import { describe, expect, it, vi } from "vitest";
import { setupTest } from "../tests.ts";

describe("nitro:preset:vercel:isr-rewrite", async () => {
  const ctx = await setupTest("vercel", {
    outDirSuffix: "-isr-rewrite",
    config: {
      // Catch-all ISR, as in the reported config.
      routeRules: { "/**": { isr: 60 } },
    },
  });

  const isrFetch = await import(resolve(ctx.outDir, "functions/[...]-isr.func/index.mjs")).then(
    (r) => r.default || r
  );

  const fetchBody = async (url: string, headers?: Record<string, string>) => {
    const res = await isrFetch.fetch(new Request(url, { headers }), { waitUntil: vi.fn() });
    return res.text();
  };

  it("restores normalized carrier values", async () => {
    expect(
      await fetchBody("https://example.com/rules/isr/other", {
        "x-now-route-matches": "__isr_route=/rules/isr",
      })
    ).toBe("/rules/isr");
    expect(await fetchBody("https://example.com/rules/isr/other?__isr_route=/rules/isr")).toBe(
      "/rules/isr"
    );
  });

  it("leaves non-normalized query values on the requested route", async () => {
    const base = "https://example.com/rules/isr/other?__isr_route=";
    expect(await fetchBody(base + "//evil.example/rules/isr")).toBe("/rules/isr/other");
    expect(await fetchBody(base + "/rules/isr/../isr")).toBe("/rules/isr/other");
  });
});

describe("nitro:preset:vercel:isr-gate", async () => {
  const ctx = await setupTest("vercel", {
    outDirSuffix: "-isr-gate",
    config: {
      rootDir: resolve(import.meta.dirname, "fixtures/vercel-isr-gate"),
      serverDir: "server",
      routeRules: { "/products/**": { isr: 60 } },
    },
  });

  const isrFetch = await import(
    resolve(ctx.outDir, "functions/products/[...]-isr.func/index.mjs")
  ).then((r) => r.default || r);

  it("applies normalized values but not dot-segment values", async () => {
    // Before the fix this matched /products/** as a string, then resolved to
    // /admin and rendered the separate admin route.
    const rejected = await isrFetch.fetch(
      new Request("https://example.com/products/foo?__isr_route=/products/../admin"),
      { waitUntil: vi.fn() }
    );
    expect(await rejected.text()).toBe("/products/foo");

    const rewritten = await isrFetch.fetch(
      new Request("https://example.com/products/foo?__isr_route=/products/bar"),
      { waitUntil: vi.fn() }
    );
    expect(await rewritten.text()).toBe("/products/bar");
  });

  it("does not rewrite to /admin outside the ISR route", async () => {
    const res = await isrFetch.fetch(
      new Request("https://example.com/products/foo?__isr_route=/admin"),
      { waitUntil: vi.fn() }
    );
    expect(await res.text()).toBe("/products/foo");
  });
});

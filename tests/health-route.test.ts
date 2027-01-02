import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/health/route";
import { getServerApiBaseUrl, serverApiFetch } from "@/lib/api/client";

describe("health route and server API base URL", () => {
  const originalInternal = process.env.INTERNAL_API_BASE_URL;
  const originalPublic = process.env.NEXT_PUBLIC_API_BASE_URL;

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalInternal === undefined) {
      delete process.env.INTERNAL_API_BASE_URL;
    } else {
      process.env.INTERNAL_API_BASE_URL = originalInternal;
    }
    if (originalPublic === undefined) {
      delete process.env.NEXT_PUBLIC_API_BASE_URL;
    } else {
      process.env.NEXT_PUBLIC_API_BASE_URL = originalPublic;
    }
  });

  it("returns 200 ok JSON from GET /api/health", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: "ok" });
  });

  it("prefers INTERNAL_API_BASE_URL for SSR and falls back to NEXT_PUBLIC_API_BASE_URL", async () => {
    process.env.NEXT_PUBLIC_API_BASE_URL = "https://api.example.com/api/v1";
    delete process.env.INTERNAL_API_BASE_URL;
    expect(getServerApiBaseUrl()).toBe("https://api.example.com/api/v1");

    process.env.INTERNAL_API_BASE_URL =
      "http://host.docker.internal:8000/api/v1";
    expect(getServerApiBaseUrl()).toBe(
      "http://host.docker.internal:8000/api/v1"
    );

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ status: "ok" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const data = await serverApiFetch<{ status: string }>(
      "/health/",
      "sessionid=abc"
    );
    expect(data).toEqual({ status: "ok" });
    expect(fetchSpy).toHaveBeenCalledWith(
      "http://host.docker.internal:8000/api/v1/health/",
      expect.objectContaining({
        method: "GET",
        cache: "no-store",
        headers: expect.objectContaining({ Cookie: "sessionid=abc" }),
      })
    );
  });
});

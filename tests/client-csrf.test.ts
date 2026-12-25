import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiError, apiFetch, setCsrfToken } from "@/lib/api/client";

describe("apiFetch CSRF & credentials", () => {
  afterEach(() => {
    setCsrfToken(null);
    vi.unstubAllGlobals();
  });

  it("fetches CSRF token and sends X-CSRFToken + credentials include on POST", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ csrf_token: "csrf-123" }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ok: true }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiFetch<{ ok: boolean }>("/auth/login/", {
      method: "POST",
      body: JSON.stringify({ email: "a@example.com", password: "pw" }),
    });

    expect(result).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const [, postInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(postInit.credentials).toBe("include");
    const headers = postInit.headers as Headers;
    expect(headers.get("X-CSRFToken")).toBe("csrf-123");
  });

  it("decodes field validation errors into ApiError", async () => {
    setCsrfToken("csrf-ready");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 400,
        json: async () => ({
          email: ["A user with this email already exists."],
        }),
      })
    );

    await expect(
      apiFetch("/users/", { method: "POST", body: JSON.stringify({}) })
    ).rejects.toMatchObject({
      name: "ApiError",
      status: 400,
      detail: "A user with this email already exists.",
      fieldErrors: { email: ["A user with this email already exists."] },
    });
    expect(ApiError).toBeDefined();
  });
});

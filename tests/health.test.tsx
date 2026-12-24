import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiHealthBadge } from "@/components/api-health-badge";
import { ApiError, apiFetch } from "@/lib/api/client";

describe("apiFetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns parsed JSON on a 200 response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ status: "ok", database: "ok" }),
      })
    );

    const data = await apiFetch<{ status: string; database: string }>(
      "/health/"
    );
    expect(data).toEqual({ status: "ok", database: "ok" });
  });

  it("throws ApiError on a non-OK response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
      })
    );

    await expect(apiFetch("/health/")).rejects.toThrow(ApiError);
  });
});

describe("ApiHealthBadge", () => {
  it("renders API online when health and database are ok", () => {
    render(<ApiHealthBadge health={{ status: "ok", database: "ok" }} />);
    expect(screen.getByText("API online")).toBeInTheDocument();
  });

  it("renders API unreachable when health is null", () => {
    render(<ApiHealthBadge health={null} />);
    expect(screen.getByText("API unreachable")).toBeInTheDocument();
  });
});

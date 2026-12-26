import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppShell } from "@/components/layout/app-shell";
import type { AuthUser } from "@/lib/api/auth";

const replaceMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({
    replace: replaceMock,
    refresh: refreshMock,
  }),
}));

const logoutMock = vi.fn();
vi.mock("@/lib/api/auth", () => ({
  logout: () => logoutMock(),
}));

function makeUser(role: AuthUser["role"]): AuthUser {
  return {
    id: 1,
    email: `${role}@example.com`,
    first_name: "Test",
    last_name: "User",
    role,
    is_active: true,
    date_joined: "2026-12-25T00:00:00Z",
    last_login: null,
  };
}

describe("AppShell", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    refreshMock.mockReset();
    logoutMock.mockReset();
  });

  it("shows Devices and Sessions links for all roles and Users link only for superadmin", () => {
    const { rerender } = render(
      <AppShell user={makeUser("user")}>
        <div>content</div>
      </AppShell>
    );
    expect(screen.getByRole("link", { name: "Devices" })).toHaveAttribute(
      "href",
      "/devices"
    );
    expect(screen.getByRole("link", { name: "Sessions" })).toHaveAttribute(
      "href",
      "/sessions"
    );
    expect(
      screen.queryByRole("link", { name: "Users" })
    ).not.toBeInTheDocument();

    rerender(
      <AppShell user={makeUser("staff")}>
        <div>content</div>
      </AppShell>
    );
    expect(screen.getByRole("link", { name: "Devices" })).toHaveAttribute(
      "href",
      "/devices"
    );
    expect(screen.getByRole("link", { name: "Sessions" })).toHaveAttribute(
      "href",
      "/sessions"
    );
    expect(
      screen.queryByRole("link", { name: "Users" })
    ).not.toBeInTheDocument();

    rerender(
      <AppShell user={makeUser("superadmin")}>
        <div>content</div>
      </AppShell>
    );
    expect(screen.getByRole("link", { name: "Devices" })).toHaveAttribute(
      "href",
      "/devices"
    );
    expect(screen.getByRole("link", { name: "Sessions" })).toHaveAttribute(
      "href",
      "/sessions"
    );
    expect(screen.getByRole("link", { name: "Users" })).toHaveAttribute(
      "href",
      "/admin/users"
    );
  });

  it("signs out and redirects to /login", async () => {
    logoutMock.mockResolvedValue(undefined);
    render(
      <AppShell user={makeUser("user")}>
        <div>content</div>
      </AppShell>
    );

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => {
      expect(logoutMock).toHaveBeenCalledTimes(1);
      expect(replaceMock).toHaveBeenCalledWith("/login");
    });
  });
});

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LoginForm } from "@/components/auth/login-form";
import { ApiError } from "@/lib/api/client";

const replaceMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    refresh: refreshMock,
  }),
}));

const loginMock = vi.fn();
vi.mock("@/lib/api/auth", () => ({
  login: (...args: unknown[]) => loginMock(...args),
}));

describe("LoginForm", () => {
  beforeEach(() => {
    replaceMock.mockReset();
    refreshMock.mockReset();
    loginMock.mockReset();
  });

  it("submits credentials and redirects to sanitized next path", async () => {
    loginMock.mockResolvedValue({ user: { id: 1 }, csrf_token: "abc" });
    render(<LoginForm nextPath="/account" />);

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "secret123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith("user@example.com", "secret123");
      expect(replaceMock).toHaveBeenCalledWith("/account");
    });
  });

  it("displays backend error alert on failed login", async () => {
    loginMock.mockRejectedValue(
      new ApiError("Invalid email or password.", 401)
    );
    render(<LoginForm />);

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "wrong" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Invalid email or password."
    );
  });
});

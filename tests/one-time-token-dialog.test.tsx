import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { OneTimeTokenDialog } from "@/components/devices/one-time-token-dialog";

describe("OneTimeTokenDialog", () => {
  it("renders warning and raw token and calls onClose when dismissed", () => {
    const onClose = vi.fn();
    render(
      <OneTimeTokenDialog
        open
        deviceSerial="MN-0001"
        deviceToken="mnk_abc123.supersecret"
        keyId="mnk_abc123"
        onClose={onClose}
      />
    );

    expect(screen.getByText("Save this token now")).toBeInTheDocument();
    expect(screen.getByText("mnk_abc123.supersecret")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "I have saved it" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

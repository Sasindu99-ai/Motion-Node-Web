import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SessionsBrowser } from "@/components/sessions/sessions-browser";
import type { Device } from "@/lib/api/devices";
import type { RecordingSession } from "@/lib/api/sessions";

const listSessionsMock = vi.fn();
const bulkSessionActionMock = vi.fn();
const deleteSessionMock = vi.fn();

vi.mock("@/lib/api/sessions", () => ({
  listSessions: (...args: unknown[]) => listSessionsMock(...args),
  bulkSessionAction: (...args: unknown[]) => bulkSessionActionMock(...args),
  deleteSession: (...args: unknown[]) => deleteSessionMock(...args),
}));

const devices: Device[] = [
  {
    id: 1,
    serial_number: "MN-A1",
    name: "Bridge Rig Alpha",
    device_model: 1,
    device_model_code: "MN-FULL",
    owner: 1,
    owner_email: "owner@example.com",
    registration_state: "active",
    firmware_version: "sim-0.1.0",
    is_simulated: true,
    created_at: "2026-12-25T00:00:00Z",
    updated_at: "2026-12-25T00:00:00Z",
    installed_sensors: [],
    status: {
      is_online: true,
      last_heartbeat_at: null,
      acquisition_state: "idle",
      sync_state: "idle",
      active_session_id: null,
      battery_pct: null,
      battery_mv: null,
      rssi_dbm: null,
      sensor_faults: [],
      updated_at: "2026-12-25T00:00:00Z",
    },
  },
];

const activeSession: RecordingSession = {
  id: "11111111-1111-1111-1111-111111111111",
  device: 1,
  device_serial: "MN-A1",
  state: "closed",
  title: "Morning Bench Run",
  notes: "",
  started_at_utc: "2026-12-25T10:00:00Z",
  stopped_at_utc: "2026-12-25T10:05:00Z",
  started_monotonic_us: 0,
  stopped_monotonic_us: 300_000_000,
  firmware_version: "sim-0.1.0",
  metadata: {},
  batch_count: 5,
  imu_sample_count: 1000,
  gnss_sample_count: 5,
  environment_sample_count: 5,
  first_monotonic_us: 0,
  last_monotonic_us: 300_000_000,
  effective_imu_rate_hz: 200,
  is_archived: false,
  archived_at: null,
  archived_by: null,
  created_at: "2026-12-25T10:00:00Z",
  updated_at: "2026-12-25T10:05:00Z",
};

const archivedSession: RecordingSession = {
  ...activeSession,
  id: "22222222-2222-2222-2222-222222222222",
  title: "Archived Sweep",
  is_archived: true,
  archived_at: "2026-12-25T11:00:00Z",
};

describe("SessionsBrowser", () => {
  beforeEach(() => {
    listSessionsMock.mockReset();
    bulkSessionActionMock.mockReset();
    deleteSessionMock.mockReset();
  });

  it("filters sessions by archive view and search query", async () => {
    listSessionsMock.mockResolvedValue([archivedSession]);

    render(
      <SessionsBrowser
        initialSessions={[activeSession]}
        devices={devices}
        currentUserRole="user"
      />
    );

    expect(screen.getByText("Morning Bench Run")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "archived" }));
    await waitFor(() => {
      expect(listSessionsMock).toHaveBeenCalledWith(
        expect.objectContaining({ archivedOnly: true, limit: 100 })
      );
      expect(screen.getByText("Archived Sweep")).toBeInTheDocument();
    });
  });

  it("requires confirmation before calling bulkSessionAction", async () => {
    bulkSessionActionMock.mockResolvedValue({
      action: "archive",
      updated_count: 1,
      sessions: [archivedSession],
    });
    listSessionsMock.mockResolvedValue([]);

    render(
      <SessionsBrowser
        initialSessions={[activeSession]}
        devices={devices}
        currentUserRole="user"
      />
    );

    fireEvent.click(
      screen.getByRole("checkbox", { name: "Select session Morning Bench Run" })
    );
    fireEvent.click(screen.getByRole("button", { name: "Archive Selected" }));

    expect(screen.getByText("Archive Selected Sessions?")).toBeInTheDocument();
    expect(bulkSessionActionMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirm Archive" }));

    await waitFor(() => {
      expect(bulkSessionActionMock).toHaveBeenCalledWith(
        [activeSession.id],
        "archive"
      );
    });
  });

  it("shows permanent delete only for superadmins on archived sessions", async () => {
    const { rerender } = render(
      <SessionsBrowser
        initialSessions={[activeSession, archivedSession]}
        devices={devices}
        currentUserRole="user"
      />
    );

    expect(
      screen.queryByRole("button", { name: "Delete Permanently" })
    ).not.toBeInTheDocument();

    rerender(
      <SessionsBrowser
        initialSessions={[activeSession, archivedSession]}
        devices={devices}
        currentUserRole="superadmin"
      />
    );

    const deleteButtons = screen.getAllByRole("button", {
      name: "Delete Permanently",
    });
    expect(deleteButtons).toHaveLength(1);

    deleteSessionMock.mockResolvedValue(undefined);
    listSessionsMock.mockResolvedValue([activeSession]);

    fireEvent.click(deleteButtons[0]);
    expect(screen.getByText("Permanently Delete Session?")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Confirm Permanent Delete" })
    );

    await waitFor(() => {
      expect(deleteSessionMock).toHaveBeenCalledWith(archivedSession.id);
    });
  });
});

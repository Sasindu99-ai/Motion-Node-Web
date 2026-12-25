import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { DeviceStateBadges } from "@/components/devices/device-state-badges";

describe("DeviceStateBadges", () => {
  it("displays connectivity, acquisition, and sync states independently", () => {
    render(
      <DeviceStateBadges
        registrationState="active"
        status={{
          is_online: false,
          last_heartbeat_at: null,
          acquisition_state: "recording",
          active_session_id: null,
          sync_state: "backlog",
          queued_batches: 4,
          oldest_queued_at: null,
          last_upload_at: null,
          last_sync_error: "",
          rssi_dbm: null,
          battery_mv: null,
          battery_pct: null,
          supply_source: "battery",
          sensor_faults: [],
          updated_at: "2026-12-25T00:00:00Z",
        }}
      />
    );

    expect(screen.getByText("Offline")).toBeInTheDocument();
    expect(screen.getByText("Recording")).toBeInTheDocument();
    expect(screen.getByText("Backlog (4)")).toBeInTheDocument();
  });

  it("renders suspended registration, fault, and sync error badges", () => {
    render(
      <DeviceStateBadges
        registrationState="suspended"
        status={{
          is_online: true,
          last_heartbeat_at: "2026-12-25T00:00:00Z",
          acquisition_state: "fault",
          active_session_id: null,
          sync_state: "error",
          queued_batches: 0,
          oldest_queued_at: null,
          last_upload_at: null,
          last_sync_error: "400 Bad Request",
          rssi_dbm: -60,
          battery_mv: 3500,
          battery_pct: 15,
          supply_source: "battery",
          sensor_faults: ["IMU_TIMEOUT"],
          updated_at: "2026-12-25T00:00:00Z",
        }}
      />
    );

    expect(screen.getByText("suspended")).toBeInTheDocument();
    expect(screen.getByText("Online")).toBeInTheDocument();
    expect(screen.getByText("Fault")).toBeInTheDocument();
    expect(screen.getByText("Sync Error")).toBeInTheDocument();
  });
});

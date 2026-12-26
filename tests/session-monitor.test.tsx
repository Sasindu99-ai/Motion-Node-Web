import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionMonitor } from "@/components/sessions/session-monitor";
import type { ImuSample, RecordingSession } from "@/lib/api/sessions";

const replaceMock = vi.fn();
const refreshMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: replaceMock,
    refresh: refreshMock,
  }),
}));

const getSessionMock = vi.fn();
const getSessionReadingsMock = vi.fn();
const downloadSessionExportMock = vi.fn();
const updateSessionMock = vi.fn();
const archiveSessionMock = vi.fn();
const unarchiveSessionMock = vi.fn();
const deleteSessionMock = vi.fn();

vi.mock("@/lib/api/sessions", () => ({
  getSession: (...args: unknown[]) => getSessionMock(...args),
  getSessionReadings: (...args: unknown[]) => getSessionReadingsMock(...args),
  downloadSessionExport: (...args: unknown[]) =>
    downloadSessionExportMock(...args),
  updateSession: (...args: unknown[]) => updateSessionMock(...args),
  archiveSession: (...args: unknown[]) => archiveSessionMock(...args),
  unarchiveSession: (...args: unknown[]) => unarchiveSessionMock(...args),
  deleteSession: (...args: unknown[]) => deleteSessionMock(...args),
}));

const baseSession: RecordingSession = {
  id: "11111111-1111-1111-1111-111111111111",
  device: 1,
  device_serial: "MN-A1",
  state: "open",
  title: "Bench Run 1",
  notes: "",
  started_at_utc: "2026-12-25T10:00:00Z",
  stopped_at_utc: null,
  started_monotonic_us: 0,
  stopped_monotonic_us: null,
  firmware_version: "sim-0.1.0",
  metadata: {},
  batch_count: 1,
  imu_sample_count: 2,
  gnss_sample_count: 0,
  environment_sample_count: 0,
  first_monotonic_us: 0,
  last_monotonic_us: 5000,
  effective_imu_rate_hz: 199.4,
  is_archived: false,
  archived_at: null,
  archived_by: null,
  created_at: "2026-12-25T10:00:00Z",
  updated_at: "2026-12-25T10:00:01Z",
};

const sample0: ImuSample = {
  sequence: 0,
  time_monotonic_us: 0,
  time_utc: null,
  accel_x_m_s2: 0.01,
  accel_y_m_s2: -0.02,
  accel_z_m_s2: 9.8,
  gyro_x_rad_s: 0.0,
  gyro_y_rad_s: 0.0,
  gyro_z_rad_s: 0.0,
  mag_x_ut: null,
  mag_y_ut: null,
  mag_z_ut: null,
  quat_w: 1.0,
  quat_x: 0.0,
  quat_y: 0.0,
  quat_z: 0.0,
};

const sample1: ImuSample = {
  ...sample0,
  sequence: 1,
  time_monotonic_us: 5000,
  accel_z_m_s2: 9.82,
};

describe("SessionMonitor", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    replaceMock.mockReset();
    refreshMock.mockReset();
    getSessionMock.mockReset();
    getSessionReadingsMock.mockReset();
    downloadSessionExportMock.mockReset();
    updateSessionMock.mockReset();
    archiveSessionMock.mockReset();
    unarchiveSessionMock.mockReset();
    deleteSessionMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("displays configured target rate separately from measured effective rate", () => {
    render(
      <SessionMonitor
        initialSession={baseSession}
        initialImu={[sample0, sample1]}
        initialGnss={[]}
        initialEnvironment={[]}
        configuredImuRateHz={200}
        hasGnss={false}
        hasEnvironment={false}
      />
    );

    expect(screen.getByText("Configured IMU Target Rate")).toBeInTheDocument();
    expect(screen.getByText("200 Hz")).toBeInTheDocument();
    expect(screen.getByText("Measured Effective IMU Rate")).toBeInTheDocument();
    expect(screen.getByText("199.4 Hz")).toBeInTheDocument();
  });

  it("polls incrementally with since_sequence and stops when paused", async () => {
    getSessionMock.mockResolvedValue({
      ...baseSession,
      imu_sample_count: 3,
      batch_count: 2,
    });
    getSessionReadingsMock.mockResolvedValue({
      session_id: baseSession.id,
      stream: "imu",
      count: 1,
      downsample_stride: 1,
      next_sequence: 2,
      imu: [
        {
          ...sample1,
          sequence: 2,
          time_monotonic_us: 10000,
          accel_z_m_s2: 9.85,
        },
      ],
    });

    render(
      <SessionMonitor
        initialSession={baseSession}
        initialImu={[sample0, sample1]}
        initialGnss={[]}
        initialEnvironment={[]}
        configuredImuRateHz={200}
        hasGnss={false}
        hasEnvironment={false}
      />
    );

    await act(async () => {
      vi.advanceTimersByTime(1600);
    });

    expect(getSessionReadingsMock).toHaveBeenCalledWith(baseSession.id, {
      stream: "imu",
      since_sequence: 1,
      limit: 500,
    });
    expect(screen.getByText("9.85 m/s²")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Pause Live" }));
    getSessionReadingsMock.mockClear();

    await act(async () => {
      vi.advanceTimersByTime(3200);
    });
    expect(getSessionReadingsMock).not.toHaveBeenCalled();
  });

  it("applies time window and stride query, pauses live polling, and exports CSV with bounds", async () => {
    vi.useRealTimers();
    getSessionReadingsMock.mockResolvedValue({
      session_id: baseSession.id,
      stream: "imu",
      count: 1,
      downsample_stride: 5,
      next_sequence: 1,
      imu: [sample1],
    });
    downloadSessionExportMock.mockResolvedValue(
      "motionnode_MN-A1_11111111_imu.csv"
    );

    render(
      <SessionMonitor
        initialSession={baseSession}
        initialImu={[sample0, sample1]}
        initialGnss={[]}
        initialEnvironment={[]}
        configuredImuRateHz={200}
        hasGnss={false}
        hasEnvironment={false}
        currentUserRole="user"
      />
    );

    fireEvent.change(screen.getByLabelText("Start (s)"), {
      target: { value: "1.5" },
    });
    fireEvent.change(screen.getByLabelText("End (s)"), {
      target: { value: "4.0" },
    });
    fireEvent.change(screen.getByLabelText("Stride"), {
      target: { value: "5" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Apply Window" }));

    await waitFor(() => {
      expect(getSessionReadingsMock).toHaveBeenCalledWith(baseSession.id, {
        stream: "imu",
        start_monotonic_us: 1_500_000,
        end_monotonic_us: 4_000_000,
        downsample_stride: 5,
        limit: 600,
      });
      expect(screen.getByText("Window active (5x)")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "IMU CSV" }));

    await waitFor(() => {
      expect(downloadSessionExportMock).toHaveBeenCalledWith(baseSession.id, {
        exportFormat: "csv",
        stream: "imu",
        startMonotonicUs: 1_500_000,
        endMonotonicUs: 4_000_000,
      });
    });
  });
});

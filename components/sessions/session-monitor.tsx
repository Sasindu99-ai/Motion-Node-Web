"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { TimeSeriesChart } from "@/components/charts/time-series-chart";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { UserRole } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import {
  archiveSession,
  deleteSession,
  downloadSessionExport,
  type EnvironmentalSample,
  getSession,
  getSessionReadings,
  type GnssFix,
  type ImuSample,
  type RecordingSession,
  type SessionExportFormat,
  type StreamName,
  unarchiveSession,
  updateSession,
} from "@/lib/api/sessions";

const MAX_IMU_WINDOW = 600;
const MAX_SLOW_WINDOW = 120;
const POLL_INTERVAL_MS = 1500;
const STRIDE_OPTIONS = [1, 2, 5, 10] as const;

interface ActiveTimeWindow {
  startMonotonicUs?: number;
  endMonotonicUs?: number;
  stride: number;
}

interface SessionMonitorProps {
  initialSession: RecordingSession;
  initialImu: ImuSample[];
  initialGnss: GnssFix[];
  initialEnvironment: EnvironmentalSample[];
  configuredImuRateHz: number | null;
  hasGnss: boolean;
  hasEnvironment: boolean;
  currentUserRole?: UserRole;
}

function appendDeduplicated<T extends { sequence: number }>(
  prev: T[],
  incoming: T[],
  maxSize: number
): T[] {
  if (incoming.length === 0) return prev;
  const lastSeq = prev.length > 0 ? prev[prev.length - 1].sequence : -1;
  const fresh = incoming.filter((item) => item.sequence > lastSeq);
  if (fresh.length === 0) return prev;
  const combined = [...prev, ...fresh];
  return combined.length > maxSize
    ? combined.slice(combined.length - maxSize)
    : combined;
}

function GnssPathPreview({ fixes }: { fixes: GnssFix[] }) {
  const valid = fixes.filter((f) => f.lat_deg != null && f.lon_deg != null);
  if (valid.length === 0) {
    return (
      <div className="text-muted-foreground flex h-[150px] items-center justify-center rounded-md border border-dashed text-sm">
        Waiting for GNSS fixes...
      </div>
    );
  }
  const lats = valid.map((f) => f.lat_deg as number);
  const lons = valid.map((f) => f.lon_deg as number);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLon = Math.min(...lons);
  const maxLon = Math.max(...lons);
  const spanLat = maxLat - minLat || 0.0001;
  const spanLon = maxLon - minLon || 0.0001;

  const pointsAttr = valid
    .map((f) => {
      const x = 16 + (((f.lon_deg as number) - minLon) / spanLon) * 268;
      const y = 134 - (((f.lat_deg as number) - minLat) / spanLat) * 118;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  return (
    <svg
      role="img"
      aria-label="GNSS relative trajectory trace"
      viewBox="0 0 300 150"
      className="bg-muted/30 h-[150px] w-full rounded-md border"
    >
      <polyline
        fill="none"
        stroke="var(--chart-1)"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        points={pointsAttr}
      />
    </svg>
  );
}

export function SessionMonitor({
  initialSession,
  initialImu,
  initialGnss,
  initialEnvironment,
  configuredImuRateHz,
  hasGnss,
  hasEnvironment,
  currentUserRole = "user",
}: SessionMonitorProps) {
  const router = useRouter();
  const [session, setSession] = useState<RecordingSession>(initialSession);
  const [imu, setImu] = useState<ImuSample[]>(
    initialImu.slice(-MAX_IMU_WINDOW)
  );
  const [gnss, setGnss] = useState<GnssFix[]>(
    initialGnss.slice(-MAX_SLOW_WINDOW)
  );
  const [environment, setEnvironment] = useState<EnvironmentalSample[]>(
    initialEnvironment.slice(-MAX_SLOW_WINDOW)
  );
  const [isLive, setIsLive] = useState<boolean>(
    initialSession.state === "open" && !initialSession.is_archived
  );
  const [pollError, setPollError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<string | null>(null);

  // Time-range & stride explorer (D-04)
  const [windowStartSec, setWindowStartSec] = useState("");
  const [windowEndSec, setWindowEndSec] = useState("");
  const [windowStride, setWindowStride] = useState<number>(1);
  const [activeWindow, setActiveWindow] = useState<ActiveTimeWindow | null>(
    null
  );
  const [isApplyingWindow, setIsApplyingWindow] = useState(false);

  // Metadata edit dialog
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(initialSession.title ?? "");
  const [editNotes, setEditNotes] = useState(initialSession.notes ?? "");
  const [isSavingMeta, setIsSavingMeta] = useState(false);

  // Lifecycle confirmation dialogs
  const [archiveConfirmOpen, setArchiveConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isMutatingLifecycle, setIsMutatingLifecycle] = useState(false);

  const isSuperadmin = currentUserRole === "superadmin";

  const lastImuSeqRef = useRef<number | undefined>(
    initialImu.length > 0
      ? initialImu[initialImu.length - 1].sequence
      : undefined
  );
  const lastGnssSeqRef = useRef<number | undefined>(
    initialGnss.length > 0
      ? initialGnss[initialGnss.length - 1].sequence
      : undefined
  );
  const lastEnvSeqRef = useRef<number | undefined>(
    initialEnvironment.length > 0
      ? initialEnvironment[initialEnvironment.length - 1].sequence
      : undefined
  );

  const pollOnce = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [nextSession, imuRes, gnssRes, envRes] = await Promise.all([
        getSession(session.id),
        getSessionReadings(session.id, {
          stream: "imu",
          since_sequence: lastImuSeqRef.current,
          limit: 500,
        }),
        hasGnss
          ? getSessionReadings(session.id, {
              stream: "gnss",
              since_sequence: lastGnssSeqRef.current,
              limit: 200,
            })
          : Promise.resolve(null),
        hasEnvironment
          ? getSessionReadings(session.id, {
              stream: "environment",
              since_sequence: lastEnvSeqRef.current,
              limit: 200,
            })
          : Promise.resolve(null),
      ]);

      setSession(nextSession);
      setPollError(null);

      if (imuRes.imu && imuRes.imu.length > 0) {
        const nextRows = imuRes.imu;
        lastImuSeqRef.current = nextRows[nextRows.length - 1].sequence;
        setImu((prev) => appendDeduplicated(prev, nextRows, MAX_IMU_WINDOW));
      }
      if (gnssRes?.gnss && gnssRes.gnss.length > 0) {
        const nextRows = gnssRes.gnss;
        lastGnssSeqRef.current = nextRows[nextRows.length - 1].sequence;
        setGnss((prev) => appendDeduplicated(prev, nextRows, MAX_SLOW_WINDOW));
      }
      if (envRes?.environment && envRes.environment.length > 0) {
        const nextRows = envRes.environment;
        lastEnvSeqRef.current = nextRows[nextRows.length - 1].sequence;
        setEnvironment((prev) =>
          appendDeduplicated(prev, nextRows, MAX_SLOW_WINDOW)
        );
      }
    } catch {
      setPollError(
        "Live polling interrupted. Will retry while Live is enabled."
      );
    } finally {
      setIsRefreshing(false);
    }
  }, [session.id, hasGnss, hasEnvironment]);

  useEffect(() => {
    if (!isLive || activeWindow !== null) return undefined;
    const timer = setInterval(() => {
      void pollOnce();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isLive, activeWindow, pollOnce]);

  async function loadWindow(nextWindow: ActiveTimeWindow | null) {
    setIsApplyingWindow(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const [imuRes, gnssRes, envRes] = await Promise.all([
        getSessionReadings(session.id, {
          stream: "imu",
          start_monotonic_us: nextWindow?.startMonotonicUs,
          end_monotonic_us: nextWindow?.endMonotonicUs,
          downsample_stride: nextWindow?.stride ?? 1,
          limit: MAX_IMU_WINDOW,
        }),
        hasGnss
          ? getSessionReadings(session.id, {
              stream: "gnss",
              start_monotonic_us: nextWindow?.startMonotonicUs,
              end_monotonic_us: nextWindow?.endMonotonicUs,
              downsample_stride: nextWindow?.stride ?? 1,
              limit: MAX_SLOW_WINDOW,
            })
          : Promise.resolve(null),
        hasEnvironment
          ? getSessionReadings(session.id, {
              stream: "environment",
              start_monotonic_us: nextWindow?.startMonotonicUs,
              end_monotonic_us: nextWindow?.endMonotonicUs,
              downsample_stride: nextWindow?.stride ?? 1,
              limit: MAX_SLOW_WINDOW,
            })
          : Promise.resolve(null),
      ]);

      const nextImu = imuRes.imu ?? [];
      const nextGnss = gnssRes?.gnss ?? [];
      const nextEnv = envRes?.environment ?? [];

      setImu(nextImu);
      setGnss(nextGnss);
      setEnvironment(nextEnv);
      lastImuSeqRef.current =
        nextImu.length > 0 ? nextImu[nextImu.length - 1].sequence : undefined;
      lastGnssSeqRef.current =
        nextGnss.length > 0
          ? nextGnss[nextGnss.length - 1].sequence
          : undefined;
      lastEnvSeqRef.current =
        nextEnv.length > 0 ? nextEnv[nextEnv.length - 1].sequence : undefined;
      setActiveWindow(nextWindow);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.detail
          : "Failed to load readings for the selected time window."
      );
    } finally {
      setIsApplyingWindow(false);
    }
  }

  function handleApplyWindow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError(null);
    const trimmedStart = windowStartSec.trim();
    const trimmedEnd = windowEndSec.trim();
    const startVal = trimmedStart === "" ? undefined : Number(trimmedStart);
    const endVal = trimmedEnd === "" ? undefined : Number(trimmedEnd);

    if (
      startVal !== undefined &&
      (!Number.isFinite(startVal) || startVal < 0)
    ) {
      setActionError("Start (s) must be a non-negative number.");
      return;
    }
    if (endVal !== undefined && (!Number.isFinite(endVal) || endVal < 0)) {
      setActionError("End (s) must be a non-negative number.");
      return;
    }
    if (startVal !== undefined && endVal !== undefined && endVal < startVal) {
      setActionError("End (s) must be greater than or equal to Start (s).");
      return;
    }

    const baseMonoUs = session.first_monotonic_us ?? 0;
    const nextWindow: ActiveTimeWindow = {
      startMonotonicUs:
        startVal !== undefined
          ? Math.round(baseMonoUs + startVal * 1_000_000)
          : undefined,
      endMonotonicUs:
        endVal !== undefined
          ? Math.round(baseMonoUs + endVal * 1_000_000)
          : undefined,
      stride: windowStride,
    };

    setIsLive(false);
    void loadWindow(nextWindow);
  }

  function handleResetWindow() {
    setWindowStartSec("");
    setWindowEndSec("");
    setWindowStride(1);
    void loadWindow(null);
  }

  async function handleExport(
    exportFormat: SessionExportFormat,
    stream?: StreamName
  ) {
    const key = stream ? `${exportFormat}-${stream}` : exportFormat;
    setIsExporting(key);
    setActionError(null);
    setActionNotice(null);
    try {
      const filename = await downloadSessionExport(session.id, {
        exportFormat,
        stream,
        startMonotonicUs: activeWindow?.startMonotonicUs,
        endMonotonicUs: activeWindow?.endMonotonicUs,
      });
      setActionNotice(`Exported ${filename}.`);
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.detail
          : "Failed to export session telemetry."
      );
    } finally {
      setIsExporting(null);
    }
  }

  function openEditDialog() {
    setEditTitle(session.title ?? "");
    setEditNotes(session.notes ?? "");
    setActionError(null);
    setIsEditOpen(true);
  }

  async function handleSaveMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSavingMeta(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const updated = await updateSession(session.id, {
        title: editTitle.trim(),
        notes: editNotes.trim(),
      });
      setSession(updated);
      setIsEditOpen(false);
      setActionNotice("Session details updated.");
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.detail
          : "Failed to update session details."
      );
    } finally {
      setIsSavingMeta(false);
    }
  }

  async function handleToggleArchive() {
    setIsMutatingLifecycle(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const updated = session.is_archived
        ? await unarchiveSession(session.id)
        : await archiveSession(session.id);
      setSession(updated);
      if (updated.is_archived) {
        setIsLive(false);
      }
      setArchiveConfirmOpen(false);
      setActionNotice(
        updated.is_archived ? "Session archived." : "Session restored."
      );
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.detail
          : "Failed to update session archive state."
      );
      setArchiveConfirmOpen(false);
    } finally {
      setIsMutatingLifecycle(false);
    }
  }

  async function handlePermanentDelete() {
    setIsMutatingLifecycle(true);
    setActionError(null);
    try {
      await deleteSession(session.id);
      setDeleteConfirmOpen(false);
      router.replace("/sessions");
      router.refresh();
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.detail
          : "Failed to permanently delete session."
      );
      setDeleteConfirmOpen(false);
    } finally {
      setIsMutatingLifecycle(false);
    }
  }

  const accelSeries = useMemo(() => {
    const toSec = (us: number) => us / 1_000_000;
    return [
      {
        name: "X",
        color: "var(--chart-1, #2563eb)",
        points: imu.map((s) => ({
          x: toSec(s.time_monotonic_us),
          y: s.accel_x_m_s2,
        })),
      },
      {
        name: "Y",
        color: "var(--chart-2, #16a34a)",
        points: imu.map((s) => ({
          x: toSec(s.time_monotonic_us),
          y: s.accel_y_m_s2,
        })),
      },
      {
        name: "Z",
        color: "var(--chart-3, #ea580c)",
        points: imu.map((s) => ({
          x: toSec(s.time_monotonic_us),
          y: s.accel_z_m_s2,
        })),
      },
    ];
  }, [imu]);

  const gyroSeries = useMemo(() => {
    const toSec = (us: number) => us / 1_000_000;
    return [
      {
        name: "X",
        color: "var(--chart-1, #2563eb)",
        points: imu.map((s) => ({
          x: toSec(s.time_monotonic_us),
          y: s.gyro_x_rad_s,
        })),
      },
      {
        name: "Y",
        color: "var(--chart-2, #16a34a)",
        points: imu.map((s) => ({
          x: toSec(s.time_monotonic_us),
          y: s.gyro_y_rad_s,
        })),
      },
      {
        name: "Z",
        color: "var(--chart-3, #ea580c)",
        points: imu.map((s) => ({
          x: toSec(s.time_monotonic_us),
          y: s.gyro_z_rad_s,
        })),
      },
    ];
  }, [imu]);

  const pressureSeries = useMemo(() => {
    const pts = environment
      .filter((s) => s.pressure_pa != null)
      .map((s) => ({
        x: s.time_monotonic_us / 1_000_000,
        y: s.pressure_pa as number,
      }));
    return [
      { name: "Pressure", color: "var(--chart-1, #2563eb)", points: pts },
    ];
  }, [environment]);

  const tempSeries = useMemo(() => {
    const pts = environment
      .filter((s) => s.temperature_c != null)
      .map((s) => ({
        x: s.time_monotonic_us / 1_000_000,
        y: s.temperature_c as number,
      }));
    return [{ name: "Temp", color: "var(--chart-3, #ea580c)", points: pts }];
  }, [environment]);

  const latestImu = imu[imu.length - 1];
  const latestGnss = gnss[gnss.length - 1];
  const latestEnv = environment[environment.length - 1];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-muted-foreground flex items-center gap-2 text-xs">
            <Link href="/sessions" className="hover:underline">
              Sessions
            </Link>
            <span>/</span>
            <Link
              href={`/devices/${session.device}`}
              className="font-mono hover:underline"
            >
              {session.device_serial}
            </Link>
            <span>/</span>
            <span>Session</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight">
              {session.title || `Session ${session.id.slice(0, 8)}`}
            </h1>
            <Badge
              variant={
                session.state === "fault_closed"
                  ? "destructive"
                  : session.state === "open"
                    ? "default"
                    : "secondary"
              }
            >
              {session.state}
            </Badge>
            {session.is_archived ? (
              <Badge variant="outline">Archived</Badge>
            ) : null}
          </div>
          <p className="text-muted-foreground font-mono text-xs">
            {session.id}
          </p>
          {session.notes ? (
            <p className="text-muted-foreground max-w-2xl text-sm">
              {session.notes}
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={isLive && !activeWindow ? "default" : "outline"}
            size="sm"
            disabled={activeWindow !== null || session.is_archived}
            onClick={() => setIsLive((prev) => !prev)}
          >
            {isLive ? "Pause Live" : "Resume Live"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={isRefreshing || activeWindow !== null}
            onClick={() => void pollOnce()}
          >
            {isRefreshing ? "Refreshing..." : "Refresh now"}
          </Button>
          <Button variant="outline" size="sm" onClick={openEditDialog}>
            Edit Details
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setArchiveConfirmOpen(true)}
          >
            {session.is_archived ? "Restore" : "Archive"}
          </Button>
          {isSuperadmin && session.is_archived ? (
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setDeleteConfirmOpen(true)}
            >
              Delete Permanently
            </Button>
          ) : null}
        </div>
      </div>

      {session.is_archived ? (
        <Alert>
          <AlertDescription>
            This session is archived
            {session.archived_at
              ? ` (${new Date(session.archived_at).toLocaleString()})`
              : ""}
            . New device uploads are blocked while archived. All stored batches
            and samples remain available for inspection and export.
          </AlertDescription>
        </Alert>
      ) : null}

      {pollError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{pollError}</AlertDescription>
        </Alert>
      ) : null}

      {actionError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      ) : null}

      {actionNotice ? (
        <Alert role="status">
          <AlertDescription>{actionNotice}</AlertDescription>
        </Alert>
      ) : null}

      {/* Configured vs Measured Sampling Rate (FR-24) & Counters */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Configured IMU Target Rate</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {configuredImuRateHz != null
                ? `${configuredImuRateHz} Hz`
                : "Not set"}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Measured Effective IMU Rate</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {session.effective_imu_rate_hz != null
                ? `${session.effective_imu_rate_hz} Hz`
                : "Awaiting samples"}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Accepted Batches</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {session.batch_count ?? 0}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Samples (IMU / GNSS / Env)</CardDescription>
            <CardTitle className="text-xl tabular-nums">
              {session.imu_sample_count ?? 0} / {session.gnss_sample_count ?? 0}{" "}
              / {session.environment_sample_count ?? 0}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Time Window Explorer & Export Toolbar */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Time Window Explorer & Export
          </CardTitle>
          <CardDescription>
            Slice readings in seconds from session start (live polling pauses
            while a custom window is active). Exports preserve canonical SI
            units and apply the active window if set.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={handleApplyWindow}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="space-y-1.5">
              <Label htmlFor="window-start-s">Start (s)</Label>
              <Input
                id="window-start-s"
                type="number"
                min="0"
                step="0.1"
                value={windowStartSec}
                onChange={(e) => setWindowStartSec(e.target.value)}
                placeholder="0.0"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="window-end-s">End (s)</Label>
              <Input
                id="window-end-s"
                type="number"
                min="0"
                step="0.1"
                value={windowEndSec}
                onChange={(e) => setWindowEndSec(e.target.value)}
                placeholder="Full session"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="window-stride">Stride</Label>
              <select
                id="window-stride"
                value={String(windowStride)}
                onChange={(e) => setWindowStride(Number(e.target.value))}
                className="border-input bg-background ring-offset-background focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:outline-none"
              >
                {STRIDE_OPTIONS.map((stride) => (
                  <option key={stride} value={String(stride)}>
                    {stride}x
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end gap-2 sm:col-span-2">
              <Button type="submit" size="sm" disabled={isApplyingWindow}>
                {isApplyingWindow ? "Loading..." : "Apply Window"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isApplyingWindow}
                onClick={handleResetWindow}
              >
                Reset
              </Button>
              {activeWindow ? (
                <Badge variant="secondary" className="ml-auto">
                  Window active ({activeWindow.stride}x)
                </Badge>
              ) : null}
            </div>
          </form>

          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <span className="text-muted-foreground mr-1 text-xs font-medium">
              Export:
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isExporting !== null}
              onClick={() => void handleExport("csv", "imu")}
            >
              {isExporting === "csv-imu" ? "Exporting..." : "IMU CSV"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isExporting !== null}
              onClick={() => void handleExport("csv", "gnss")}
            >
              {isExporting === "csv-gnss" ? "Exporting..." : "GNSS CSV"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isExporting !== null}
              onClick={() => void handleExport("csv", "environment")}
            >
              {isExporting === "csv-environment" ? "Exporting..." : "Env CSV"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isExporting !== null}
              onClick={() => void handleExport("json")}
            >
              {isExporting === "json" ? "Exporting..." : "JSON"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* IMU Waveforms */}
      <div className="grid gap-4 lg:grid-cols-2">
        <TimeSeriesChart
          title="IMU Acceleration"
          unit="m/s²"
          ariaLabel="IMU acceleration time series chart"
          series={accelSeries}
        />
        <TimeSeriesChart
          title="IMU Angular Velocity"
          unit="rad/s"
          ariaLabel="IMU angular velocity time series chart"
          series={gyroSeries}
        />
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">
            Latest Orientation Quaternion (w, x, y, z)
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 font-mono text-sm sm:grid-cols-4">
          <div>
            w: {latestImu?.quat_w != null ? latestImu.quat_w.toFixed(4) : "—"}
          </div>
          <div>
            x: {latestImu?.quat_x != null ? latestImu.quat_x.toFixed(4) : "—"}
          </div>
          <div>
            y: {latestImu?.quat_y != null ? latestImu.quat_y.toFixed(4) : "—"}
          </div>
          <div>
            z: {latestImu?.quat_z != null ? latestImu.quat_z.toFixed(4) : "—"}
          </div>
        </CardContent>
      </Card>

      {hasEnvironment || environment.length > 0 ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <TimeSeriesChart
            title="Barometric Pressure"
            unit="Pa"
            ariaLabel="Barometric pressure time series chart"
            series={pressureSeries}
          />
          <TimeSeriesChart
            title="Ambient Temperature"
            unit="°C"
            ariaLabel="Ambient temperature time series chart"
            series={tempSeries}
          />
          {latestEnv?.relative_humidity_pct != null ? (
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>
                  Latest Relative Humidity (provisional)
                </CardDescription>
                <CardTitle className="text-xl tabular-nums">
                  {latestEnv.relative_humidity_pct.toFixed(1)}%
                </CardTitle>
              </CardHeader>
            </Card>
          ) : null}
        </div>
      ) : null}

      {hasGnss || gnss.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">GNSS Position & Fix</CardTitle>
            <CardDescription>
              Relative path trace across the latest {gnss.length} buffered
              fix(es).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2">
            <GnssPathPreview fixes={gnss} />
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-muted-foreground text-xs">Latitude</p>
                <p className="font-mono">
                  {latestGnss?.lat_deg != null
                    ? `${latestGnss.lat_deg.toFixed(6)}°`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Longitude</p>
                <p className="font-mono">
                  {latestGnss?.lon_deg != null
                    ? `${latestGnss.lon_deg.toFixed(6)}°`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Altitude</p>
                <p className="font-mono">
                  {latestGnss?.alt_m != null
                    ? `${latestGnss.alt_m.toFixed(1)} m`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Speed</p>
                <p className="font-mono">
                  {latestGnss?.speed_m_s != null
                    ? `${latestGnss.speed_m_s.toFixed(2)} m/s`
                    : "—"}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Fix Quality</p>
                <p className="tabular-nums">{latestGnss?.fix_quality ?? "—"}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">
                  Satellites / HDOP
                </p>
                <p className="tabular-nums">
                  {latestGnss?.satellites ?? "—"} /{" "}
                  {latestGnss?.hdop != null ? latestGnss.hdop.toFixed(2) : "—"}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Edit Metadata Dialog */}
      <Dialog
        open={isEditOpen}
        onOpenChange={(open) => {
          if (!open && !isSavingMeta) setIsEditOpen(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Session Details</DialogTitle>
            <DialogDescription>
              Update the human-readable title and lab notes for this session.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveMetadata} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="session-edit-title">Title</Label>
              <Input
                id="session-edit-title"
                maxLength={160}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder="e.g. Bridge Span Vibration Run 1"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="session-edit-notes">Notes</Label>
              <Textarea
                id="session-edit-notes"
                rows={4}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Mounting orientation, ambient conditions, observations..."
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSavingMeta}
                onClick={() => setIsEditOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingMeta}>
                {isSavingMeta ? "Saving..." : "Save Details"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Archive / Restore Confirmation Dialog */}
      <Dialog
        open={archiveConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !isMutatingLifecycle) setArchiveConfirmOpen(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {session.is_archived ? "Restore Session?" : "Archive Session?"}
            </DialogTitle>
            <DialogDescription>
              {session.is_archived
                ? "This will return the session to the active list."
                : "This will soft-archive the session and pause device uploads for it. All telemetry batches and samples remain preserved."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isMutatingLifecycle}
              onClick={() => setArchiveConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isMutatingLifecycle}
              onClick={() => void handleToggleArchive()}
            >
              {isMutatingLifecycle
                ? "Updating..."
                : session.is_archived
                  ? "Confirm Restore"
                  : "Confirm Archive"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Permanent Delete Confirmation Dialog (Superadmin, Archived Only) */}
      <Dialog
        open={deleteConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !isMutatingLifecycle) setDeleteConfirmOpen(false);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Permanently Delete Session?</DialogTitle>
            <DialogDescription>
              This action cannot be undone. All batches and typed samples for
              this archived session will be permanently erased, leaving an audit
              log entry.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isMutatingLifecycle}
              onClick={() => setDeleteConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isMutatingLifecycle}
              onClick={() => void handlePermanentDelete()}
            >
              {isMutatingLifecycle ? "Deleting..." : "Confirm Permanent Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

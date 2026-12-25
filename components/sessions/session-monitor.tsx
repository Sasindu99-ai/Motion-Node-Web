"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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
  type EnvironmentalSample,
  getSession,
  getSessionReadings,
  type GnssFix,
  type ImuSample,
  type RecordingSession,
} from "@/lib/api/sessions";

const MAX_IMU_WINDOW = 600;
const MAX_SLOW_WINDOW = 120;
const POLL_INTERVAL_MS = 1500;

interface SessionMonitorProps {
  initialSession: RecordingSession;
  initialImu: ImuSample[];
  initialGnss: GnssFix[];
  initialEnvironment: EnvironmentalSample[];
  configuredImuRateHz: number | null;
  hasGnss: boolean;
  hasEnvironment: boolean;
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
}: SessionMonitorProps) {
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
    initialSession.state === "open"
  );
  const [pollError, setPollError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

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
    if (!isLive) return undefined;
    const timer = setInterval(() => {
      void pollOnce();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [isLive, pollOnce]);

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
            <Link href="/devices" className="hover:underline">
              Devices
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
          </div>
          <p className="text-muted-foreground font-mono text-xs">
            {session.id}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={isLive ? "default" : "outline"}
            size="sm"
            onClick={() => setIsLive((prev) => !prev)}
          >
            {isLive ? "Pause Live" : "Resume Live"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={() => void pollOnce()}
          >
            {isRefreshing ? "Refreshing..." : "Refresh now"}
          </Button>
        </div>
      </div>

      {pollError ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{pollError}</AlertDescription>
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
    </div>
  );
}

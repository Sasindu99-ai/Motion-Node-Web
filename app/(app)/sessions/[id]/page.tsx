import { cookies } from "next/headers";
import Link from "next/link";

import { SessionMonitor } from "@/components/sessions/session-monitor";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getServerMe } from "@/lib/api/auth";
import { getServerDevice } from "@/lib/api/devices";
import { getServerSession, getServerSessionReadings } from "@/lib/api/sessions";

export const dynamic = "force-dynamic";

interface SessionPageProps {
  params: Promise<{ id: string }>;
}

export default async function SessionDetailPage({ params }: SessionPageProps) {
  const { id } = await params;
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  const [session, me] = await Promise.all([
    getServerSession(id, cookieHeader),
    getServerMe(cookieHeader),
  ]);
  if (!session) {
    return (
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>404 — Session Not Found</CardTitle>
          <CardDescription>
            This recording session does not exist or you do not have permission
            to view it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/devices" />}
          >
            Back to Devices
          </Button>
        </CardContent>
      </Card>
    );
  }

  const device = await getServerDevice(session.device, cookieHeader);
  const enabledSensors = new Set(
    (device?.installed_sensors ?? [])
      .filter((s) => s.is_enabled)
      .map((s) => s.sensor_code)
  );
  const imuSensor = (device?.installed_sensors ?? []).find(
    (s) => s.sensor_code === "imu" && s.is_enabled
  );
  const hasGnss =
    enabledSensors.has("gnss") || (session.gnss_sample_count ?? 0) > 0;
  const hasEnvironment =
    enabledSensors.has("pressure") ||
    enabledSensors.has("temperature") ||
    enabledSensors.has("humidity") ||
    (session.environment_sample_count ?? 0) > 0;

  const [imuRes, gnssRes, envRes] = await Promise.all([
    getServerSessionReadings(
      session.id,
      { stream: "imu", limit: 600 },
      cookieHeader
    ),
    hasGnss
      ? getServerSessionReadings(
          session.id,
          { stream: "gnss", limit: 120 },
          cookieHeader
        )
      : Promise.resolve(null),
    hasEnvironment
      ? getServerSessionReadings(
          session.id,
          { stream: "environment", limit: 120 },
          cookieHeader
        )
      : Promise.resolve(null),
  ]);

  return (
    <SessionMonitor
      initialSession={session}
      initialImu={imuRes?.imu ?? []}
      initialGnss={gnssRes?.gnss ?? []}
      initialEnvironment={envRes?.environment ?? []}
      configuredImuRateHz={imuSensor?.configured_rate_hz ?? null}
      hasGnss={hasGnss}
      hasEnvironment={hasEnvironment}
      currentUserRole={me?.role ?? "user"}
    />
  );
}

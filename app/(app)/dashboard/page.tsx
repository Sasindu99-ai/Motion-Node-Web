import { cookies } from "next/headers";
import Link from "next/link";

import { ApiHealthBadge } from "@/components/api-health-badge";
import { DeviceStateBadges } from "@/components/devices/device-state-badges";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getServerMe } from "@/lib/api/auth";
import { listServerDevices } from "@/lib/api/devices";
import { getHealth } from "@/lib/api/health";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const [user, health, devices] = await Promise.all([
    getServerMe(cookieHeader),
    getHealth(),
    listServerDevices(cookieHeader),
  ]);

  const authorizedDevices = devices ?? [];
  const onlineCount = authorizedDevices.filter(
    (d) => d.status?.is_online
  ).length;
  const recordingCount = authorizedDevices.filter(
    (d) => d.status?.acquisition_state === "recording"
  ).length;
  const attentionCount = authorizedDevices.filter(
    (d) =>
      d.status?.acquisition_state === "fault" ||
      d.status?.sync_state === "backlog" ||
      d.status?.sync_state === "error" ||
      (Array.isArray(d.status?.sensor_faults) &&
        d.status.sensor_faults.length > 0)
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="text-muted-foreground text-sm">
            Signed in as {user?.email} ({user?.role}).
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ApiHealthBadge health={health} />
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/devices" />}
          >
            View all devices
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Authorized Devices</CardDescription>
            <CardTitle className="text-3xl tabular-nums">
              {authorizedDevices.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Online Now</CardDescription>
            <CardTitle className="text-3xl tabular-nums">
              {onlineCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Recording Now</CardDescription>
            <CardTitle className="text-3xl tabular-nums">
              {recordingCount}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Backlog / Faults</CardDescription>
            <CardTitle className="text-3xl tabular-nums">
              {attentionCount}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Devices</CardTitle>
          <CardDescription>
            Connectivity, acquisition, and upload sync states are reported
            independently.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {authorizedDevices.length === 0 ? (
            <div className="text-muted-foreground flex flex-col items-start gap-3 py-4 text-sm">
              <p>
                No devices are currently assigned or granted to your account.
              </p>
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href="/devices" />}
              >
                Open Devices
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Serial</TableHead>
                  <TableHead>Model</TableHead>
                  <TableHead>States</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {authorizedDevices.slice(0, 6).map((device) => (
                  <TableRow key={device.id}>
                    <TableCell>
                      <div className="font-medium">{device.serial_number}</div>
                      {device.name ? (
                        <div className="text-muted-foreground text-xs">
                          {device.name}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {device.device_model_code}
                    </TableCell>
                    <TableCell>
                      <DeviceStateBadges
                        status={device.status}
                        registrationState={device.registration_state}
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        nativeButton={false}
                        render={<Link href={`/devices/${device.id}`} />}
                      >
                        Inspect
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

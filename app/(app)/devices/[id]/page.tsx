import { cookies } from "next/headers";
import Link from "next/link";

import { DeviceDetailView } from "@/components/devices/device-detail-view";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getServerMe } from "@/lib/api/auth";
import {
  getServerDevice,
  listServerDeviceAccessGrants,
  listServerQuarantinedBatches,
} from "@/lib/api/devices";
import { listServerDeviceSessions } from "@/lib/api/sessions";
import { listServerUsers } from "@/lib/api/users";

export const dynamic = "force-dynamic";

interface DeviceDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function DeviceDetailPage({
  params,
}: DeviceDetailPageProps) {
  const { id } = await params;
  const deviceId = Number.parseInt(id, 10);
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  const [me, device] = await Promise.all([
    getServerMe(cookieHeader),
    Number.isFinite(deviceId)
      ? getServerDevice(deviceId, cookieHeader)
      : Promise.resolve(null),
  ]);

  if (!me || !device) {
    return (
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>404 — Device Not Found</CardTitle>
          <CardDescription>
            This device does not exist or you do not have permission to view it.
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

  const isSuperadmin = me.role === "superadmin";
  const [sessions, quarantined, grants, users] = await Promise.all([
    listServerDeviceSessions(device.id, cookieHeader),
    listServerQuarantinedBatches(device.id, cookieHeader),
    isSuperadmin
      ? listServerDeviceAccessGrants(device.id, cookieHeader)
      : Promise.resolve([]),
    isSuperadmin ? listServerUsers(cookieHeader) : Promise.resolve([]),
  ]);

  return (
    <DeviceDetailView
      initialDevice={device}
      initialSessions={sessions ?? []}
      initialGrants={grants ?? []}
      initialQuarantined={quarantined}
      users={users ?? []}
      currentUser={me}
    />
  );
}

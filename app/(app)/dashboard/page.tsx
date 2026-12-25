import { cookies } from "next/headers";

import { ApiHealthBadge } from "@/components/api-health-badge";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getServerMe } from "@/lib/api/auth";
import { getHealth } from "@/lib/api/health";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const [user, health] = await Promise.all([
    getServerMe(cookieStore.toString()),
    getHealth(),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="text-muted-foreground text-sm">
            Signed in as {user?.email} ({user?.role}).
          </p>
        </div>
        <ApiHealthBadge health={health} />
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Devices</CardTitle>
              <Badge variant="outline">Plan 002</Badge>
            </div>
            <CardDescription>
              Registered MotionNode units, sensor capabilities, and connectivity
              status.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            Device registry and per-device authorization grants will appear here
            in the next milestone.
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Recording Sessions</CardTitle>
              <Badge variant="outline">Plan 003+</Badge>
            </div>
            <CardDescription>
              Live acquisition runs, synchronization status, and telemetry
              exports.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            Session monitoring and live IMU/GNSS/environmental charts will be
            enabled once batch ingestion is active.
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

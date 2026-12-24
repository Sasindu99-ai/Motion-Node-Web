import { ApiHealthBadge } from "@/components/api-health-badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getHealth } from "@/lib/api/health";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const health = await getHealth();

  return (
    <main className="bg-background flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <CardTitle className="text-2xl">MotionNode</CardTitle>
            <ApiHealthBadge health={health} />
          </div>
          <CardDescription>
            Miniature Multi-Sensor Wireless Motion Instrumentation System
          </CardDescription>
        </CardHeader>
        <CardContent className="text-muted-foreground text-sm">
          Frontend baseline is running. Device management, live telemetry
          charts, and session browsing will be added in upcoming milestones.
        </CardContent>
      </Card>
    </main>
  );
}

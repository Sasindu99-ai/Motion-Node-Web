import { Badge } from "@/components/ui/badge";
import type { HealthResponse } from "@/lib/api/health";

interface ApiHealthBadgeProps {
  health: HealthResponse | null;
}

export function ApiHealthBadge({ health }: ApiHealthBadgeProps) {
  const isOnline = health?.status === "ok" && health?.database === "ok";

  return (
    <Badge variant={isOnline ? "default" : "destructive"}>
      {isOnline ? "API online" : "API unreachable"}
    </Badge>
  );
}

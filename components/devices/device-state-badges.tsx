import { Badge } from "@/components/ui/badge";
import type { DeviceStatus, RegistrationState } from "@/lib/api/devices";

interface DeviceStateBadgesProps {
  status: DeviceStatus | null | undefined;
  registrationState?: RegistrationState;
}

export function DeviceStateBadges({
  status,
  registrationState,
}: DeviceStateBadgesProps) {
  const isOnline = Boolean(status?.is_online);
  const acquisitionState = status?.acquisition_state ?? "idle";
  const syncState = status?.sync_state ?? "idle";
  const queuedBatches = status?.queued_batches ?? 0;

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      aria-label="Device status indicators"
    >
      {registrationState && registrationState !== "active" ? (
        <Badge variant="destructive" className="capitalize">
          {registrationState}
        </Badge>
      ) : null}

      <Badge variant={isOnline ? "default" : "secondary"}>
        {isOnline ? "Online" : "Offline"}
      </Badge>

      <Badge
        variant={
          acquisitionState === "fault"
            ? "destructive"
            : acquisitionState === "recording"
              ? "default"
              : "outline"
        }
      >
        {acquisitionState === "recording"
          ? "Recording"
          : acquisitionState === "fault"
            ? "Fault"
            : "Idle"}
      </Badge>

      <Badge
        variant={
          syncState === "error"
            ? "destructive"
            : syncState === "backlog" || syncState === "uploading"
              ? "secondary"
              : "outline"
        }
      >
        {syncState === "error"
          ? "Sync Error"
          : syncState === "backlog"
            ? queuedBatches > 0
              ? `Backlog (${queuedBatches})`
              : "Backlog"
            : syncState === "uploading"
              ? "Uploading"
              : "Synced"}
      </Badge>
    </div>
  );
}

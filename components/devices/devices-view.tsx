"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { DeviceModelsDialog } from "@/components/devices/device-models-dialog";
import { DeviceStateBadges } from "@/components/devices/device-state-badges";
import { OneTimeTokenDialog } from "@/components/devices/one-time-token-dialog";
import { RegisterDeviceDialog } from "@/components/devices/register-device-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AuthUser } from "@/lib/api/auth";
import type {
  Device,
  DeviceModel,
  DeviceRegisterResponse,
  SensorType,
} from "@/lib/api/devices";

type QuickFilter = "all" | "online" | "recording" | "issues";

interface DevicesViewProps {
  initialDevices: Device[];
  initialModels: DeviceModel[];
  sensorTypes: SensorType[];
  users: AuthUser[];
  isSuperadmin: boolean;
}

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Never";
  return new Date(iso).toLocaleString();
}

export function DevicesView({
  initialDevices,
  initialModels,
  sensorTypes,
  users,
  isSuperadmin,
}: DevicesViewProps) {
  const [devices, setDevices] = useState<Device[]>(initialDevices);
  const [models, setModels] = useState<DeviceModel[]>(initialModels);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<QuickFilter>("all");
  const [issuedToken, setIssuedToken] = useState<{
    serial: string;
    token: string;
    keyId: string;
  } | null>(null);

  const filteredDevices = useMemo(() => {
    const query = search.trim().toLowerCase();
    return devices.filter((device) => {
      if (filter === "online" && !device.status?.is_online) return false;
      if (
        filter === "recording" &&
        device.status?.acquisition_state !== "recording"
      )
        return false;
      if (filter === "issues") {
        const hasIssue =
          device.status?.acquisition_state === "fault" ||
          device.status?.sync_state === "backlog" ||
          device.status?.sync_state === "error" ||
          (Array.isArray(device.status?.sensor_faults) &&
            device.status.sensor_faults.length > 0);
        if (!hasIssue) return false;
      }

      if (!query) return true;
      return (
        device.serial_number.toLowerCase().includes(query) ||
        (device.name ?? "").toLowerCase().includes(query) ||
        device.device_model_code.toLowerCase().includes(query)
      );
    });
  }, [devices, search, filter]);

  function handleDeviceRegistered(response: DeviceRegisterResponse) {
    setDevices((prev) => [response.device, ...prev]);
    setIssuedToken({
      serial: response.device.serial_number,
      token: response.device_token,
      keyId: response.credential.key_id,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Devices</h1>
          <p className="text-muted-foreground text-sm">
            Monitor authorized units, sensor profiles, and independent runtime
            states.
          </p>
        </div>

        {isSuperadmin ? (
          <div className="flex flex-wrap items-center gap-2">
            <DeviceModelsDialog
              models={models}
              sensorTypes={sensorTypes}
              onModelCreated={(model) => setModels((prev) => [...prev, model])}
            />
            <RegisterDeviceDialog
              models={models}
              users={users}
              onDeviceRegistered={handleDeviceRegistered}
            />
          </div>
        ) : null}
      </div>

      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Authorized Fleet</CardTitle>
            <CardDescription>
              Showing {filteredDevices.length} of {devices.length} device(s).
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Search serial, name, model..."
              aria-label="Search devices"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-56"
            />
            {(
              [
                ["all", "All"],
                ["online", "Online"],
                ["recording", "Recording"],
                ["issues", "Sync / Faults"],
              ] as const
            ).map(([key, label]) => (
              <Button
                key={key}
                size="sm"
                variant={filter === key ? "default" : "outline"}
                onClick={() => setFilter(key)}
              >
                {label}
              </Button>
            ))}
          </div>
        </CardHeader>

        <CardContent>
          {filteredDevices.length === 0 ? (
            <p className="text-muted-foreground py-8 text-center text-sm">
              {devices.length === 0
                ? isSuperadmin
                  ? "No devices registered yet. Create a model and register your first device."
                  : "No devices are currently assigned or granted to your account."
                : "No devices match the current search or filter."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Serial / Name</TableHead>
                    <TableHead>Model</TableHead>
                    <TableHead>
                      Status (Connectivity · Acquisition · Sync)
                    </TableHead>
                    <TableHead>Sensors</TableHead>
                    <TableHead>Last Heartbeat</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredDevices.map((device) => (
                    <TableRow key={device.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-medium">
                            {device.serial_number}
                          </span>
                          {device.is_simulated ? (
                            <Badge variant="outline" className="text-[10px]">
                              SIM
                            </Badge>
                          ) : null}
                        </div>
                        {device.name ? (
                          <div className="text-muted-foreground text-xs">
                            {device.name}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">
                          {device.device_model_code}
                        </div>
                        {device.firmware_version ? (
                          <div className="text-muted-foreground font-mono text-xs">
                            fw {device.firmware_version}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <DeviceStateBadges
                          status={device.status}
                          registrationState={device.registration_state}
                        />
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {device.installed_sensors
                          .filter((s) => s.is_enabled)
                          .map((s) => s.sensor_code)
                          .join(", ") || "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {formatTimestamp(device.status?.last_heartbeat_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          nativeButton={false}
                          render={<Link href={`/devices/${device.id}`} />}
                        >
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <OneTimeTokenDialog
        open={issuedToken !== null}
        deviceSerial={issuedToken?.serial ?? ""}
        deviceToken={issuedToken?.token ?? null}
        keyId={issuedToken?.keyId ?? null}
        onClose={() => setIssuedToken(null)}
      />
    </div>
  );
}

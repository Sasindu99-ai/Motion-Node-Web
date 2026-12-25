"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";

import { DeviceStateBadges } from "@/components/devices/device-state-badges";
import { OneTimeTokenDialog } from "@/components/devices/one-time-token-dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AuthUser } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import {
  createDeviceAccessGrant,
  deleteDeviceAccessGrant,
  type Device,
  type DeviceAccess,
  type PermissionLevel,
  type QuarantinedBatch,
  type RegistrationState,
  revokeDeviceCredential,
  rotateDeviceCredential,
  updateDevice,
} from "@/lib/api/devices";
import type { RecordingSession } from "@/lib/api/sessions";

interface DeviceDetailViewProps {
  initialDevice: Device;
  initialSessions: RecordingSession[];
  initialGrants: DeviceAccess[];
  initialQuarantined: QuarantinedBatch[] | null;
  users: AuthUser[];
  currentUser: AuthUser;
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

export function DeviceDetailView({
  initialDevice,
  initialSessions,
  initialGrants,
  initialQuarantined,
  users,
  currentUser,
}: DeviceDetailViewProps) {
  const isSuperadmin = currentUser.role === "superadmin";
  const isOwner = initialDevice.owner === currentUser.id;
  const canEditName = isSuperadmin || isOwner;

  const [device, setDevice] = useState<Device>(initialDevice);
  const [grants, setGrants] = useState<DeviceAccess[]>(initialGrants);
  const [feedback, setFeedback] = useState<{
    kind: "error" | "success";
    text: string;
  } | null>(null);

  // Metadata edit state
  const [editName, setEditName] = useState(device.name ?? "");
  const [editOwner, setEditOwner] = useState<string>(
    device.owner ? String(device.owner) : "none"
  );
  const [editRegState, setEditRegState] = useState<RegistrationState>(
    device.registration_state ?? "active"
  );
  const [isSavingMeta, setIsSavingMeta] = useState(false);

  // Credential confirmation dialogs
  const [rotateConfirmOpen, setRotateConfirmOpen] = useState(false);
  const [revokeConfirmOpen, setRevokeConfirmOpen] = useState(false);
  const [isCredBusy, setIsCredBusy] = useState(false);
  const [issuedToken, setIssuedToken] = useState<{
    token: string;
    keyId: string;
  } | null>(null);

  // Access grant form state
  const staffUsers = users.filter((u) => u.role === "staff");
  const [grantUserId, setGrantUserId] = useState<string>(
    staffUsers[0] ? String(staffUsers[0].id) : ""
  );
  const [grantLevel, setGrantLevel] = useState<PermissionLevel>("viewer");
  const [grantExpiry, setGrantExpiry] = useState("");
  const [isGrantBusy, setIsGrantBusy] = useState(false);

  const status = device.status;
  const sensorFaults = Array.isArray(status?.sensor_faults)
    ? (status.sensor_faults as unknown[]).map(String)
    : [];

  async function handleSaveMetadata(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);
    setIsSavingMeta(true);
    try {
      const payload = isSuperadmin
        ? {
            name: editName.trim(),
            owner: editOwner === "none" ? null : Number.parseInt(editOwner, 10),
            registration_state: editRegState,
          }
        : { name: editName.trim() };
      const updated = await updateDevice(device.id, payload);
      setDevice(updated);
      setFeedback({ kind: "success", text: "Device settings saved." });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof ApiError ? err.detail : "Unable to update device.",
      });
    } finally {
      setIsSavingMeta(false);
    }
  }

  async function handleRotateCredential() {
    setFeedback(null);
    setIsCredBusy(true);
    try {
      const res = await rotateDeviceCredential(device.id, "dashboard-rotation");
      setRotateConfirmOpen(false);
      setIssuedToken({ token: res.device_token, keyId: res.credential.key_id });
    } catch (err) {
      setFeedback({
        kind: "error",
        text:
          err instanceof ApiError ? err.detail : "Unable to rotate credential.",
      });
    } finally {
      setIsCredBusy(false);
    }
  }

  async function handleRevokeCredential() {
    setFeedback(null);
    setIsCredBusy(true);
    try {
      await revokeDeviceCredential(device.id);
      setRevokeConfirmOpen(false);
      setFeedback({
        kind: "success",
        text: "Active device credential revoked. The device can no longer authenticate until rotated.",
      });
    } catch (err) {
      setFeedback({
        kind: "error",
        text:
          err instanceof ApiError ? err.detail : "Unable to revoke credential.",
      });
    } finally {
      setIsCredBusy(false);
    }
  }

  async function handleAddGrant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!grantUserId) return;
    setFeedback(null);
    setIsGrantBusy(true);
    try {
      const created = await createDeviceAccessGrant(device.id, {
        user: Number.parseInt(grantUserId, 10),
        permission_level: grantLevel,
        expires_at: grantExpiry ? new Date(grantExpiry).toISOString() : null,
      });
      setGrants((prev) => [...prev, created]);
      setGrantExpiry("");
      setFeedback({ kind: "success", text: "Staff access grant added." });
    } catch (err) {
      setFeedback({
        kind: "error",
        text:
          err instanceof ApiError
            ? err.detail
            : "Unable to create access grant.",
      });
    } finally {
      setIsGrantBusy(false);
    }
  }

  async function handleDeleteGrant(grantId: number) {
    setFeedback(null);
    setIsGrantBusy(true);
    try {
      await deleteDeviceAccessGrant(device.id, grantId);
      setGrants((prev) => prev.filter((g) => g.id !== grantId));
      setFeedback({ kind: "success", text: "Access grant revoked." });
    } catch (err) {
      setFeedback({
        kind: "error",
        text: err instanceof ApiError ? err.detail : "Unable to revoke grant.",
      });
    } finally {
      setIsGrantBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="text-muted-foreground flex items-center gap-2 text-xs">
            <Link href="/devices" className="hover:underline">
              Devices
            </Link>
            <span>/</span>
            <span className="font-mono">{device.serial_number}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-mono text-2xl font-semibold tracking-tight">
              {device.serial_number}
            </h1>
            {device.is_simulated ? (
              <Badge variant="outline">Simulated</Badge>
            ) : null}
          </div>
          <p className="text-muted-foreground text-sm">
            {device.name ? `${device.name} · ` : ""}Model{" "}
            {device.device_model_code}
            {device.owner_email
              ? ` · Owner: ${device.owner_email}`
              : " · Unassigned"}
          </p>
        </div>

        <DeviceStateBadges
          status={status}
          registrationState={device.registration_state}
        />
      </div>

      {feedback ? (
        <Alert
          variant={feedback.kind === "error" ? "destructive" : "default"}
          role="alert"
        >
          <AlertDescription>{feedback.text}</AlertDescription>
        </Alert>
      ) : null}

      {sensorFaults.length > 0 ? (
        <Alert variant="destructive" role="alert">
          <AlertTitle>Active Sensor Faults Reported</AlertTitle>
          <AlertDescription>{sensorFaults.join(", ")}</AlertDescription>
        </Alert>
      ) : null}

      {/* 3 Independent State Cards (FR-22) */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Connectivity & Power</CardDescription>
            <CardTitle className="text-lg">
              {status?.is_online ? "Online" : "Offline"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground space-y-1 text-xs">
            <div>Last heartbeat: {formatDate(status?.last_heartbeat_at)}</div>
            <div>
              RSSI: {status?.rssi_dbm != null ? `${status.rssi_dbm} dBm` : "—"}
            </div>
            <div>
              Battery:{" "}
              {status?.battery_pct != null
                ? `${status.battery_pct.toFixed(1)}%`
                : "—"}
              {status?.battery_mv != null ? ` (${status.battery_mv} mV)` : ""}
            </div>
            <div className="capitalize">
              Supply: {status?.supply_source ?? "unknown"}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Acquisition State</CardDescription>
            <CardTitle className="text-lg capitalize">
              {status?.acquisition_state ?? "idle"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground space-y-2 text-xs">
            <div>Firmware: {device.firmware_version || "—"}</div>
            <div>Registration: {device.registration_state ?? "active"}</div>
            {status?.active_session_id ? (
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<Link href={`/sessions/${status.active_session_id}`} />}
              >
                Monitor active session
              </Button>
            ) : (
              <div>Active session: None</div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Synchronization & Queue</CardDescription>
            <CardTitle className="text-lg capitalize">
              {status?.sync_state ?? "idle"}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground space-y-1 text-xs">
            <div>Queued batches: {status?.queued_batches ?? 0}</div>
            <div>Last upload: {formatDate(status?.last_upload_at)}</div>
            {status?.last_sync_error ? (
              <div className="text-destructive font-medium">
                Error: {status.last_sync_error}
              </div>
            ) : (
              <div>Sync error: None</div>
            )}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="sessions">
        <TabsList>
          <TabsTrigger value="sessions">Sessions & Sensors</TabsTrigger>
          {initialQuarantined !== null ? (
            <TabsTrigger value="diagnostics">
              Quarantined ({initialQuarantined.length})
            </TabsTrigger>
          ) : null}
          {canEditName || isSuperadmin ? (
            <TabsTrigger value="settings">Settings & Access</TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="sessions" className="mt-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recording Sessions</CardTitle>
              <CardDescription>
                Each continuous acquisition run groups telemetry batches and
                typed samples.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {initialSessions.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  No recording sessions recorded for this device yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Session</TableHead>
                        <TableHead>State</TableHead>
                        <TableHead>Samples (IMU / GNSS / Env)</TableHead>
                        <TableHead>Measured IMU Rate</TableHead>
                        <TableHead>Started</TableHead>
                        <TableHead className="text-right">Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {initialSessions.map((session) => (
                        <TableRow key={session.id}>
                          <TableCell>
                            <div className="font-medium">
                              {session.title || session.id.slice(0, 8)}
                            </div>
                            <div className="text-muted-foreground font-mono text-xs">
                              {session.id}
                            </div>
                          </TableCell>
                          <TableCell>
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
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {session.imu_sample_count ?? 0} /{" "}
                            {session.gnss_sample_count ?? 0} /{" "}
                            {session.environment_sample_count ?? 0}
                          </TableCell>
                          <TableCell className="tabular-nums">
                            {session.effective_imu_rate_hz != null
                              ? `${session.effective_imu_rate_hz} Hz`
                              : "—"}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-xs">
                            {formatDate(
                              session.started_at_utc ?? session.created_at
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant={
                                session.state === "open" ? "default" : "outline"
                              }
                              size="sm"
                              nativeButton={false}
                              render={<Link href={`/sessions/${session.id}`} />}
                            >
                              {session.state === "open"
                                ? "Monitor Live"
                                : "Inspect"}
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

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Installed Sensors</CardTitle>
              <CardDescription>
                Actual sensor channels configured on this device unit.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {device.installed_sensors.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  No installed sensors configured.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sensor</TableHead>
                      <TableHead>Channel</TableHead>
                      <TableHead>Unit</TableHead>
                      <TableHead>Target Rate</TableHead>
                      <TableHead>Enabled</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {device.installed_sensors.map((sensor) => (
                      <TableRow key={sensor.id}>
                        <TableCell className="font-mono text-sm">
                          {sensor.sensor_code}
                        </TableCell>
                        <TableCell>{sensor.channel}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {sensor.unit || "—"}
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {sensor.configured_rate_hz != null
                            ? `${sensor.configured_rate_hz} Hz`
                            : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              sensor.is_enabled ? "default" : "secondary"
                            }
                          >
                            {sensor.is_enabled ? "Enabled" : "Disabled"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {initialQuarantined !== null ? (
          <TabsContent value="diagnostics" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Quarantined Batches</CardTitle>
                <CardDescription>
                  Rejected payloads recorded for diagnostics (forbidden Wi-Fi
                  payloads are never stored).
                </CardDescription>
              </CardHeader>
              <CardContent>
                {initialQuarantined.length === 0 ? (
                  <p className="text-muted-foreground py-6 text-center text-sm">
                    No quarantined batches recorded for this device.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Received</TableHead>
                          <TableHead>Reason</TableHead>
                          <TableHead>Schema</TableHead>
                          <TableHead>Batch ID</TableHead>
                          <TableHead>Details</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {initialQuarantined.map((item) => (
                          <TableRow key={item.id}>
                            <TableCell className="text-xs">
                              {formatDate(item.received_at)}
                            </TableCell>
                            <TableCell>
                              <Badge variant="destructive">
                                {item.reason_code}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {item.schema_version ?? "—"}
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {item.batch_id ?? "—"}
                            </TableCell>
                            <TableCell className="max-w-xs truncate font-mono text-xs">
                              {JSON.stringify(item.error_detail)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        ) : null}

        {canEditName || isSuperadmin ? (
          <TabsContent value="settings" className="mt-4 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Device Settings</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={handleSaveMetadata}
                  className="max-w-md space-y-4"
                >
                  <div className="space-y-2">
                    <Label htmlFor="edit-device-name">Friendly Name</Label>
                    <Input
                      id="edit-device-name"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      disabled={isSavingMeta}
                    />
                  </div>

                  {isSuperadmin ? (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="edit-device-owner">Owner</Label>
                        <Select
                          value={editOwner}
                          onValueChange={(value) => {
                            if (value) setEditOwner(value);
                          }}
                          disabled={isSavingMeta}
                        >
                          <SelectTrigger
                            id="edit-device-owner"
                            className="w-full"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">Unassigned</SelectItem>
                            {users.map((u) => (
                              <SelectItem key={u.id} value={String(u.id)}>
                                {u.email} ({u.role})
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="edit-device-state">
                          Registration State
                        </Label>
                        <Select
                          value={editRegState}
                          onValueChange={(value) => {
                            if (value)
                              setEditRegState(value as RegistrationState);
                          }}
                          disabled={isSavingMeta}
                        >
                          <SelectTrigger
                            id="edit-device-state"
                            className="w-full"
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="provisioned">
                              Provisioned
                            </SelectItem>
                            <SelectItem value="active">Active</SelectItem>
                            <SelectItem value="suspended">Suspended</SelectItem>
                            <SelectItem value="decommissioned">
                              Decommissioned
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  ) : null}

                  <Button type="submit" disabled={isSavingMeta}>
                    {isSavingMeta ? "Saving..." : "Save changes"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {isSuperadmin ? (
              <>
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Device Credentials
                    </CardTitle>
                    <CardDescription>
                      Per-device credentials are hashed server-side and isolated
                      from user accounts.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-wrap gap-3">
                    <Button
                      variant="outline"
                      onClick={() => setRotateConfirmOpen(true)}
                    >
                      Rotate Credential
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() => setRevokeConfirmOpen(true)}
                    >
                      Revoke Credential
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Staff Access Grants
                    </CardTitle>
                    <CardDescription>
                      Explicitly grant staff users scoped access to this device.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {grants.length === 0 ? (
                      <p className="text-muted-foreground text-sm">
                        No active staff grants.
                      </p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Grantee</TableHead>
                            <TableHead>Permission</TableHead>
                            <TableHead>Expires</TableHead>
                            <TableHead className="text-right">Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {grants.map((g) => (
                            <TableRow key={g.id}>
                              <TableCell>
                                {g.user_email ?? g.group_name ?? "—"}
                              </TableCell>
                              <TableCell>
                                <Badge
                                  variant="secondary"
                                  className="capitalize"
                                >
                                  {g.permission_level}
                                </Badge>
                              </TableCell>
                              <TableCell className="text-muted-foreground text-xs">
                                {formatDate(g.expires_at)}
                              </TableCell>
                              <TableCell className="text-right">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={isGrantBusy}
                                  onClick={() => handleDeleteGrant(g.id)}
                                >
                                  Revoke
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}

                    {staffUsers.length > 0 ? (
                      <form
                        onSubmit={handleAddGrant}
                        className="flex flex-wrap items-end gap-3 border-t pt-4"
                      >
                        <div className="space-y-1.5">
                          <Label htmlFor="grant-user">Staff User</Label>
                          <Select
                            value={grantUserId}
                            onValueChange={(value) => {
                              if (value) setGrantUserId(value);
                            }}
                          >
                            <SelectTrigger id="grant-user" className="w-56">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {staffUsers.map((u) => (
                                <SelectItem key={u.id} value={String(u.id)}>
                                  {u.email}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="grant-level">Level</Label>
                          <Select
                            value={grantLevel}
                            onValueChange={(value) => {
                              if (value)
                                setGrantLevel(value as PermissionLevel);
                            }}
                          >
                            <SelectTrigger id="grant-level" className="w-36">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="viewer">Viewer</SelectItem>
                              <SelectItem value="operator">Operator</SelectItem>
                              <SelectItem value="manager">Manager</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="grant-expiry">
                            Expires (optional)
                          </Label>
                          <Input
                            id="grant-expiry"
                            type="datetime-local"
                            value={grantExpiry}
                            onChange={(e) => setGrantExpiry(e.target.value)}
                            className="w-52"
                          />
                        </div>

                        <Button type="submit" disabled={isGrantBusy}>
                          Add Grant
                        </Button>
                      </form>
                    ) : (
                      <p className="text-muted-foreground text-xs">
                        Create a user with the &quot;staff&quot; role under
                        Users to assign direct grants.
                      </p>
                    )}
                  </CardContent>
                </Card>
              </>
            ) : null}
          </TabsContent>
        ) : null}
      </Tabs>

      {/* Confirm Rotate Credential */}
      <Dialog open={rotateConfirmOpen} onOpenChange={setRotateConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rotate Device Credential?</DialogTitle>
            <DialogDescription>
              The current credential for {device.serial_number} will be revoked
              immediately and a new one-time token will be generated.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRotateConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={handleRotateCredential} disabled={isCredBusy}>
              {isCredBusy ? "Rotating..." : "Rotate credential"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Revoke Credential */}
      <Dialog open={revokeConfirmOpen} onOpenChange={setRevokeConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Revoke Device Credential?</DialogTitle>
            <DialogDescription>
              {device.serial_number} will immediately lose API access until a
              new credential is issued.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRevokeConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleRevokeCredential}
              disabled={isCredBusy}
            >
              {isCredBusy ? "Revoking..." : "Revoke credential"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <OneTimeTokenDialog
        open={issuedToken !== null}
        deviceSerial={device.serial_number}
        deviceToken={issuedToken?.token ?? null}
        keyId={issuedToken?.keyId ?? null}
        onClose={() => setIssuedToken(null)}
      />
    </div>
  );
}

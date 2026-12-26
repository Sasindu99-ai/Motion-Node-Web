"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useMemo, useState } from "react";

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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { UserRole } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import type { Device } from "@/lib/api/devices";
import {
  type BulkSessionActionType,
  bulkSessionAction,
  deleteSession,
  listSessions,
  type RecordingSession,
  type SessionState,
} from "@/lib/api/sessions";

type ArchiveView = "active" | "archived" | "all";

interface SessionsBrowserProps {
  initialSessions: RecordingSession[];
  devices: Device[];
  currentUserRole: UserRole;
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString();
}

export function SessionsBrowser({
  initialSessions,
  devices,
  currentUserRole,
}: SessionsBrowserProps) {
  const [sessions, setSessions] = useState<RecordingSession[]>(initialSessions);
  const [search, setSearch] = useState("");
  const [deviceFilter, setDeviceFilter] = useState("all");
  const [stateFilter, setStateFilter] = useState<"all" | SessionState>("all");
  const [archiveView, setArchiveView] = useState<ArchiveView>("active");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingBulkAction, setPendingBulkAction] =
    useState<BulkSessionActionType | null>(null);
  const [isMutating, setIsMutating] = useState(false);
  const [sessionToDelete, setSessionToDelete] =
    useState<RecordingSession | null>(null);

  const isSuperadmin = currentUserRole === "superadmin";

  const fetchFiltered = useCallback(
    async (overrides?: {
      search?: string;
      deviceFilter?: string;
      stateFilter?: "all" | SessionState;
      archiveView?: ArchiveView;
    }) => {
      const nextSearch = overrides?.search ?? search;
      const nextDevice = overrides?.deviceFilter ?? deviceFilter;
      const nextState = overrides?.stateFilter ?? stateFilter;
      const nextArchive = overrides?.archiveView ?? archiveView;

      setIsLoading(true);
      setError(null);
      try {
        const result = await listSessions({
          search: nextSearch || undefined,
          deviceId: nextDevice !== "all" ? Number(nextDevice) : undefined,
          state: nextState !== "all" ? nextState : undefined,
          archivedOnly: nextArchive === "archived",
          includeArchived: nextArchive === "all",
          limit: 100,
        });
        setSessions(result);
        setSelectedIds([]);
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.detail
            : "Failed to load recording sessions."
        );
      } finally {
        setIsLoading(false);
      }
    },
    [search, deviceFilter, stateFilter, archiveView]
  );

  function handleFilterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void fetchFiltered();
  }

  function handleArchiveViewChange(nextView: ArchiveView) {
    setArchiveView(nextView);
    void fetchFiltered({ archiveView: nextView });
  }

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedSessions = useMemo(
    () => sessions.filter((s) => selectedSet.has(s.id)),
    [sessions, selectedSet]
  );
  const allVisibleSelected =
    sessions.length > 0 && selectedIds.length === sessions.length;
  const canBulkArchive = selectedSessions.some((s) => !s.is_archived);
  const canBulkRestore = selectedSessions.some((s) => s.is_archived);

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(sessions.map((s) => s.id));
    }
  }

  function toggleRow(sessionId: string) {
    setSelectedIds((prev) =>
      prev.includes(sessionId)
        ? prev.filter((id) => id !== sessionId)
        : [...prev, sessionId]
    );
  }

  async function confirmBulkAction() {
    if (!pendingBulkAction || selectedIds.length === 0) return;
    setIsMutating(true);
    setError(null);
    setNotice(null);
    try {
      const result = await bulkSessionAction(selectedIds, pendingBulkAction);
      const verb = pendingBulkAction === "archive" ? "archived" : "restored";
      setNotice(`${result.updated_count} session(s) processed (${verb}).`);
      setPendingBulkAction(null);
      await fetchFiltered();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail
          : "Bulk session update failed. No changes were applied."
      );
      setPendingBulkAction(null);
    } finally {
      setIsMutating(false);
    }
  }

  async function confirmPermanentDelete() {
    if (!sessionToDelete) return;
    setIsMutating(true);
    setError(null);
    setNotice(null);
    try {
      await deleteSession(sessionToDelete.id);
      setNotice(
        `Permanently deleted session ${sessionToDelete.title || sessionToDelete.id.slice(0, 8)}.`
      );
      setSessionToDelete(null);
      await fetchFiltered();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail
          : "Failed to permanently delete session."
      );
      setSessionToDelete(null);
    } finally {
      setIsMutating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold tracking-tight">Sessions</h1>
        <p className="text-muted-foreground text-sm">
          Browse, filter, archive, restore, and inspect historical recording
          sessions across your authorized devices.
        </p>
      </div>

      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {notice ? (
        <Alert role="status">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardHeader className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-base">Filter Sessions</CardTitle>
              <CardDescription>
                Showing {sessions.length} session(s) in current view.
              </CardDescription>
            </div>
            <div
              role="group"
              aria-label="Archive status filter"
              className="flex items-center gap-1"
            >
              {(["active", "archived", "all"] as const).map((view) => (
                <Button
                  key={view}
                  type="button"
                  size="sm"
                  variant={archiveView === view ? "default" : "outline"}
                  aria-pressed={archiveView === view}
                  onClick={() => handleArchiveViewChange(view)}
                  className="capitalize"
                >
                  {view}
                </Button>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleFilterSubmit}
            className="grid gap-3 md:grid-cols-4"
          >
            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="sessions-search">Search</Label>
              <Input
                id="sessions-search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, serial, or device name..."
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sessions-device-filter">Device</Label>
              <select
                id="sessions-device-filter"
                value={deviceFilter}
                onChange={(e) => {
                  setDeviceFilter(e.target.value);
                  void fetchFiltered({ deviceFilter: e.target.value });
                }}
                className="border-input bg-background ring-offset-background focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:outline-none"
              >
                <option value="all">All devices</option>
                {devices.map((device) => (
                  <option key={device.id} value={String(device.id)}>
                    {device.serial_number}
                    {device.name ? ` — ${device.name}` : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sessions-state-filter">State</Label>
              <div className="flex gap-2">
                <select
                  id="sessions-state-filter"
                  value={stateFilter}
                  onChange={(e) => {
                    const value = e.target.value as "all" | SessionState;
                    setStateFilter(value);
                    void fetchFiltered({ stateFilter: value });
                  }}
                  className="border-input bg-background ring-offset-background focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs focus-visible:ring-2 focus-visible:outline-none"
                >
                  <option value="all">All states</option>
                  <option value="open">open</option>
                  <option value="closed">closed</option>
                  <option value="fault_closed">fault_closed</option>
                </select>
                <Button type="submit" variant="outline" disabled={isLoading}>
                  {isLoading ? "Loading..." : "Apply"}
                </Button>
              </div>
            </div>
          </form>
        </CardHeader>

        <CardContent className="space-y-4">
          {selectedIds.length > 0 ? (
            <div className="bg-muted/60 flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
              <span className="font-medium tabular-nums">
                {selectedIds.length} session(s) selected
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {canBulkArchive ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPendingBulkAction("archive")}
                  >
                    Archive Selected
                  </Button>
                ) : null}
                {canBulkRestore ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setPendingBulkAction("unarchive")}
                  >
                    Restore Selected
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedIds([])}
                >
                  Clear
                </Button>
              </div>
            </div>
          ) : null}

          {sessions.length === 0 ? (
            <div className="text-muted-foreground rounded-md border border-dashed py-10 text-center text-sm">
              No recording sessions match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all visible sessions"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAll}
                        className="border-input h-4 w-4 rounded"
                      />
                    </TableHead>
                    <TableHead>Session</TableHead>
                    <TableHead>Device</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Samples (IMU / GNSS / Env)</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sessions.map((session) => {
                    const label = session.title || session.id.slice(0, 8);
                    return (
                      <TableRow key={session.id}>
                        <TableCell>
                          <input
                            type="checkbox"
                            aria-label={`Select session ${label}`}
                            checked={selectedSet.has(session.id)}
                            onChange={() => toggleRow(session.id)}
                            className="border-input h-4 w-4 rounded"
                          />
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/sessions/${session.id}`}
                            className="font-medium hover:underline"
                          >
                            {label}
                          </Link>
                          <p className="text-muted-foreground font-mono text-xs">
                            {session.id.slice(0, 8)}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Link
                            href={`/devices/${session.device}`}
                            className="font-mono text-xs hover:underline"
                          >
                            {session.device_serial}
                          </Link>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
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
                            {session.is_archived ? (
                              <Badge variant="outline">Archived</Badge>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="tabular-nums">
                          {session.imu_sample_count ?? 0} /{" "}
                          {session.gnss_sample_count ?? 0} /{" "}
                          {session.environment_sample_count ?? 0}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-xs tabular-nums">
                          {formatDateTime(session.created_at)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              nativeButton={false}
                              render={<Link href={`/sessions/${session.id}`} />}
                            >
                              Open
                            </Button>
                            {isSuperadmin && session.is_archived ? (
                              <Button
                                type="button"
                                variant="destructive"
                                size="sm"
                                onClick={() => setSessionToDelete(session)}
                              >
                                Delete Permanently
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={pendingBulkAction !== null}
        onOpenChange={(open) => {
          if (!open && !isMutating) setPendingBulkAction(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingBulkAction === "archive"
                ? "Archive Selected Sessions?"
                : "Restore Selected Sessions?"}
            </DialogTitle>
            <DialogDescription>
              {pendingBulkAction === "archive"
                ? `This will soft-archive ${selectedIds.length} selected session(s). All raw batches and samples remain safely preserved and can be restored later.`
                : `This will restore ${selectedIds.length} selected session(s) back to the active session list.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isMutating}
              onClick={() => setPendingBulkAction(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isMutating}
              onClick={() => void confirmBulkAction()}
            >
              {isMutating
                ? "Applying..."
                : pendingBulkAction === "archive"
                  ? "Confirm Archive"
                  : "Confirm Restore"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={sessionToDelete !== null}
        onOpenChange={(open) => {
          if (!open && !isMutating) setSessionToDelete(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Permanently Delete Session?</DialogTitle>
            <DialogDescription>
              This action cannot be undone. Session{" "}
              <span className="font-mono font-medium">
                {sessionToDelete?.title || sessionToDelete?.id.slice(0, 8)}
              </span>{" "}
              and all associated telemetry batches and typed samples will be
              permanently erased. An audit record will be kept.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isMutating}
              onClick={() => setSessionToDelete(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isMutating}
              onClick={() => void confirmPermanentDelete()}
            >
              {isMutating ? "Deleting..." : "Confirm Permanent Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

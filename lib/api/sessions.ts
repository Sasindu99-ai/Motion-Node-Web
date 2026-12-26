import { apiDownload, apiFetch, serverApiFetch } from "./client";
import type { components } from "./types";

export type RecordingSession = components["schemas"]["RecordingSession"];
export type SessionState = components["schemas"]["StateEnum"];
export type StreamName = components["schemas"]["StreamEnum"];
export type BulkSessionActionType = components["schemas"]["ActionEnum"];
export type BulkSessionActionResponse =
  components["schemas"]["BulkSessionActionResponse"];
export type SessionReadingsResponse =
  components["schemas"]["SessionReadingsResponse"];
export type ImuSample = components["schemas"]["ImuSample"];
export type GnssFix = components["schemas"]["GnssFix"];
export type EnvironmentalSample = components["schemas"]["EnvironmentalSample"];
export type SessionExportFormat = "csv" | "json";

export interface ListSessionsOptions {
  deviceId?: number;
  state?: SessionState;
  includeArchived?: boolean;
  archivedOnly?: boolean;
  search?: string;
  limit?: number;
}

export interface ReadingsQueryParams {
  stream: StreamName;
  since_sequence?: number;
  start_monotonic_us?: number;
  end_monotonic_us?: number;
  limit?: number;
  downsample_stride?: number;
}

export interface SessionExportOptions {
  exportFormat: SessionExportFormat;
  stream?: StreamName;
  startMonotonicUs?: number;
  endMonotonicUs?: number;
}

function buildSessionsQuery(options?: ListSessionsOptions): string {
  const params = new URLSearchParams();
  if (options?.deviceId !== undefined) {
    params.set("device_id", String(options.deviceId));
  }
  if (options?.state) {
    params.set("state", options.state);
  }
  if (options?.archivedOnly) {
    params.set("archived_only", "true");
  } else if (options?.includeArchived) {
    params.set("include_archived", "true");
  }
  if (options?.search?.trim()) {
    params.set("search", options.search.trim());
  }
  if (options?.limit !== undefined) {
    params.set("limit", String(options.limit));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

function buildReadingsQuery(params: ReadingsQueryParams): string {
  const qs = new URLSearchParams();
  qs.set("stream", params.stream);
  if (params.since_sequence !== undefined) {
    qs.set("since_sequence", String(params.since_sequence));
  }
  if (params.start_monotonic_us !== undefined) {
    qs.set("start_monotonic_us", String(params.start_monotonic_us));
  }
  if (params.end_monotonic_us !== undefined) {
    qs.set("end_monotonic_us", String(params.end_monotonic_us));
  }
  if (params.limit !== undefined) {
    qs.set("limit", String(params.limit));
  }
  if (params.downsample_stride !== undefined) {
    qs.set("downsample_stride", String(params.downsample_stride));
  }
  return `?${qs.toString()}`;
}

export async function listSessions(
  options?: ListSessionsOptions
): Promise<RecordingSession[]> {
  return apiFetch<RecordingSession[]>(
    `/sessions/${buildSessionsQuery(options)}`
  );
}

export async function listServerSessions(
  cookieHeader: string,
  options?: ListSessionsOptions
): Promise<RecordingSession[] | null> {
  return serverApiFetch<RecordingSession[]>(
    `/sessions/${buildSessionsQuery(options)}`,
    cookieHeader
  );
}

export async function listDeviceSessions(
  deviceId: number,
  options?: ListSessionsOptions
): Promise<RecordingSession[]> {
  return apiFetch<RecordingSession[]>(
    `/devices/${deviceId}/sessions/${buildSessionsQuery(options)}`
  );
}

export async function listServerDeviceSessions(
  deviceId: number,
  cookieHeader: string,
  options?: ListSessionsOptions
): Promise<RecordingSession[] | null> {
  return serverApiFetch<RecordingSession[]>(
    `/devices/${deviceId}/sessions/${buildSessionsQuery(options)}`,
    cookieHeader
  );
}

export async function getSession(sessionId: string): Promise<RecordingSession> {
  return apiFetch<RecordingSession>(`/sessions/${sessionId}/`);
}

export async function getServerSession(
  sessionId: string,
  cookieHeader: string
): Promise<RecordingSession | null> {
  return serverApiFetch<RecordingSession>(
    `/sessions/${sessionId}/`,
    cookieHeader
  );
}

export async function updateSession(
  sessionId: string,
  input: { title?: string; notes?: string }
): Promise<RecordingSession> {
  return apiFetch<RecordingSession>(`/sessions/${sessionId}/`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

export async function archiveSession(
  sessionId: string
): Promise<RecordingSession> {
  return apiFetch<RecordingSession>(`/sessions/${sessionId}/archive/`, {
    method: "POST",
  });
}

export async function unarchiveSession(
  sessionId: string
): Promise<RecordingSession> {
  return apiFetch<RecordingSession>(`/sessions/${sessionId}/unarchive/`, {
    method: "POST",
  });
}

export async function bulkSessionAction(
  sessionIds: string[],
  action: BulkSessionActionType
): Promise<BulkSessionActionResponse> {
  return apiFetch<BulkSessionActionResponse>("/sessions/bulk-action/", {
    method: "POST",
    body: JSON.stringify({
      session_ids: sessionIds,
      action,
    }),
  });
}

export async function deleteSession(sessionId: string): Promise<void> {
  await apiFetch<void>(`/sessions/${sessionId}/`, {
    method: "DELETE",
  });
}

export async function downloadSessionExport(
  sessionId: string,
  options: SessionExportOptions
): Promise<string> {
  const params = new URLSearchParams();
  params.set("export_format", options.exportFormat);
  if (options.stream) {
    params.set("stream", options.stream);
  }
  if (options.startMonotonicUs !== undefined) {
    params.set("start_monotonic_us", String(options.startMonotonicUs));
  }
  if (options.endMonotonicUs !== undefined) {
    params.set("end_monotonic_us", String(options.endMonotonicUs));
  }

  const shortId = sessionId.slice(0, 8);
  const fallback =
    options.exportFormat === "csv"
      ? `motionnode_${shortId}_${options.stream ?? "imu"}.csv`
      : `motionnode_${shortId}.json`;

  const { blob, filename } = await apiDownload(
    `/sessions/${sessionId}/export/?${params.toString()}`,
    fallback
  );

  if (
    typeof document !== "undefined" &&
    typeof URL.createObjectURL === "function"
  ) {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  }

  return filename;
}

export async function getSessionReadings(
  sessionId: string,
  params: ReadingsQueryParams
): Promise<SessionReadingsResponse> {
  return apiFetch<SessionReadingsResponse>(
    `/sessions/${sessionId}/readings/${buildReadingsQuery(params)}`
  );
}

export async function getServerSessionReadings(
  sessionId: string,
  params: ReadingsQueryParams,
  cookieHeader: string
): Promise<SessionReadingsResponse | null> {
  return serverApiFetch<SessionReadingsResponse>(
    `/sessions/${sessionId}/readings/${buildReadingsQuery(params)}`,
    cookieHeader
  );
}

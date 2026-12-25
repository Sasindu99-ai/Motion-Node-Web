import { apiFetch, serverApiFetch } from "./client";
import type { components } from "./types";

export type RecordingSession = components["schemas"]["RecordingSession"];
export type SessionState = components["schemas"]["StateEnum"];
export type StreamName = components["schemas"]["StreamEnum"];
export type SessionReadingsResponse =
  components["schemas"]["SessionReadingsResponse"];
export type ImuSample = components["schemas"]["ImuSample"];
export type GnssFix = components["schemas"]["GnssFix"];
export type EnvironmentalSample = components["schemas"]["EnvironmentalSample"];

export interface ListSessionsOptions {
  state?: SessionState;
  includeArchived?: boolean;
}

export interface ReadingsQueryParams {
  stream: StreamName;
  since_sequence?: number;
  start_monotonic_us?: number;
  end_monotonic_us?: number;
  limit?: number;
  downsample_stride?: number;
}

function buildSessionsQuery(options?: ListSessionsOptions): string {
  const params = new URLSearchParams();
  if (options?.state) {
    params.set("state", options.state);
  }
  if (options?.includeArchived) {
    params.set("include_archived", "true");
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

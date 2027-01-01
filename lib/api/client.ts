export type FieldErrors = Record<string, string[]>;

export class ApiError extends Error {
  readonly status: number;
  readonly detail: string;
  readonly fieldErrors: FieldErrors;

  constructor(message: string, status: number, fieldErrors: FieldErrors = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.detail = message;
    this.fieldErrors = fieldErrors;
  }
}

let cachedCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  cachedCsrfToken = token;
}

export function getApiBaseUrl(): string {
  return process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";
}

export function getServerApiBaseUrl(): string {
  return process.env.INTERNAL_API_BASE_URL || getApiBaseUrl();
}

function buildUrl(path: string, baseUrlOverride?: string): string {
  const baseUrl = (baseUrlOverride ?? getApiBaseUrl()).replace(/\/+$/, "");
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

function isMutatingMethod(method: string | undefined): boolean {
  const upper = (method ?? "GET").toUpperCase();
  return upper !== "GET" && upper !== "HEAD" && upper !== "OPTIONS";
}

async function ensureCsrfToken(): Promise<string | null> {
  if (cachedCsrfToken) {
    return cachedCsrfToken;
  }
  const response = await fetch(buildUrl("/auth/csrf/"), {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    return null;
  }
  const data = (await response.json()) as { csrf_token?: string };
  cachedCsrfToken = data.csrf_token ?? null;
  return cachedCsrfToken;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  let detail = `API request failed with status ${response.status}`;
  const fieldErrors: FieldErrors = {};

  try {
    const body = (await response.json()) as Record<string, unknown>;
    if (typeof body.detail === "string") {
      detail = body.detail;
    } else if (
      Array.isArray(body.non_field_errors) &&
      typeof body.non_field_errors[0] === "string"
    ) {
      detail = body.non_field_errors[0];
    }

    for (const [key, value] of Object.entries(body)) {
      if (key === "detail" || key === "non_field_errors") {
        continue;
      }
      if (Array.isArray(value)) {
        const messages = value.filter(
          (item): item is string => typeof item === "string"
        );
        if (messages.length > 0) {
          fieldErrors[key] = messages;
        }
      } else if (typeof value === "string") {
        fieldErrors[key] = [value];
      }
    }

    const firstFieldError = Object.values(fieldErrors)[0]?.[0];
    if (detail.startsWith("API request failed") && firstFieldError) {
      detail = firstFieldError;
    }
  } catch {
    // Keep fallback status message when response body is not JSON.
  }

  return new ApiError(detail, response.status, fieldErrors);
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (isMutatingMethod(init?.method) && !headers.has("X-CSRFToken")) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers.set("X-CSRFToken", csrfToken);
    }
  }

  const response = await fetch(buildUrl(path), {
    ...init,
    credentials: "include",
    headers,
  });

  if (!response.ok) {
    if (response.status === 403) {
      cachedCsrfToken = null;
    }
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function apiDownload(
  path: string,
  fallbackFilename: string
): Promise<{ blob: Blob; filename: string }> {
  const response = await fetch(buildUrl(path), {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  const disposition = response.headers.get("Content-Disposition") ?? "";
  const quotedMatch = disposition.match(/filename="([^"]+)"/i);
  const plainMatch = disposition.match(/filename=([^;\s]+)/i);
  const filename =
    quotedMatch?.[1] ??
    plainMatch?.[1]?.replace(/^"|"$/g, "") ??
    fallbackFilename;
  const blob = await response.blob();
  return { blob, filename };
}

export async function serverApiFetch<T>(
  path: string,
  cookieHeader: string
): Promise<T | null> {
  try {
    const response = await fetch(buildUrl(path, getServerApiBaseUrl()), {
      method: "GET",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
    });
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

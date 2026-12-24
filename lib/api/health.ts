import { apiFetch } from "./client";

export interface HealthResponse {
  status: string;
  database: string;
}

export async function getHealth(): Promise<HealthResponse | null> {
  try {
    return await apiFetch<HealthResponse>("/health/", { cache: "no-store" });
  } catch {
    return null;
  }
}

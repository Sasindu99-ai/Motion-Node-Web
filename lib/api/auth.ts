import { apiFetch, serverApiFetch, setCsrfToken } from "./client";
import type { components } from "./types";

export type UserRole = components["schemas"]["RoleEnum"];
export type AuthUser = components["schemas"]["User"];
export type LoginResponse = components["schemas"]["LoginResponse"];

export async function getCsrf(): Promise<string> {
  const data = await apiFetch<components["schemas"]["Csrf"]>("/auth/csrf/");
  setCsrfToken(data.csrf_token);
  return data.csrf_token;
}

export async function login(
  email: string,
  password: string
): Promise<LoginResponse> {
  const data = await apiFetch<LoginResponse>("/auth/login/", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  setCsrfToken(data.csrf_token);
  return data;
}

export async function logout(): Promise<void> {
  await apiFetch<void>("/auth/logout/", { method: "POST" });
  setCsrfToken(null);
}

export async function getMe(): Promise<AuthUser> {
  return apiFetch<AuthUser>("/auth/me/");
}

export async function getServerMe(
  cookieHeader: string
): Promise<AuthUser | null> {
  return serverApiFetch<AuthUser>("/auth/me/", cookieHeader);
}

export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  await apiFetch<void>("/auth/password/", {
    method: "POST",
    body: JSON.stringify({
      current_password: currentPassword,
      new_password: newPassword,
    }),
  });
}

import type { AuthUser, UserRole } from "./auth";
import { apiFetch, serverApiFetch } from "./client";

export interface CreateUserInput {
  email: string;
  password: string;
  first_name?: string;
  last_name?: string;
  role: UserRole;
}

export interface UpdateUserInput {
  first_name?: string;
  last_name?: string;
  role?: UserRole;
  is_active?: boolean;
}

export async function listUsers(): Promise<AuthUser[]> {
  return apiFetch<AuthUser[]>("/users/");
}

export async function listServerUsers(
  cookieHeader: string
): Promise<AuthUser[] | null> {
  return serverApiFetch<AuthUser[]>("/users/", cookieHeader);
}

export async function createUser(input: CreateUserInput): Promise<AuthUser> {
  return apiFetch<AuthUser>("/users/", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function updateUser(
  userId: number,
  input: UpdateUserInput
): Promise<AuthUser> {
  return apiFetch<AuthUser>(`/users/${userId}/`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}

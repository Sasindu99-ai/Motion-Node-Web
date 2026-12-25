"use client";

import { type FormEvent, useState } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import type { AuthUser, UserRole } from "@/lib/api/auth";
import { ApiError } from "@/lib/api/client";
import { createUser, updateUser } from "@/lib/api/users";

interface UsersManagerProps {
  initialUsers: AuthUser[];
  currentUserId: number;
}

export function UsersManager({
  initialUsers,
  currentUserId,
}: UsersManagerProps) {
  const [users, setUsers] = useState<AuthUser[]>(initialUsers);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [role, setRole] = useState<UserRole>("user");

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setIsCreating(true);
    try {
      const created = await createUser({
        email: email.trim(),
        password,
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        role,
      });
      setUsers((prev) => [...prev, created]);
      setEmail("");
      setPassword("");
      setFirstName("");
      setLastName("");
      setRole("user");
      setCreateOpen(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Unable to create user.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleRoleChange(target: AuthUser, nextRole: UserRole) {
    setError(null);
    setBusyUserId(target.id);
    try {
      const updated = await updateUser(target.id, { role: nextRole });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Unable to update role.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleToggleActive(target: AuthUser) {
    setError(null);
    setBusyUserId(target.id);
    try {
      const updated = await updateUser(target.id, {
        is_active: !target.is_active,
      });
      setUsers((prev) => prev.map((u) => (u.id === target.id ? updated : u)));
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.detail
          : "Unable to update account status."
      );
    } finally {
      setBusyUserId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
          <p className="text-muted-foreground text-sm">
            Provision accounts and manage MotionNode roles.
          </p>
        </div>

        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger render={<Button />}>New User</DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create User</DialogTitle>
              <DialogDescription>
                Provision a new MotionNode account. Passwords are validated by
                the backend.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="new-user-email">Email</Label>
                <Input
                  id="new-user-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={isCreating}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="new-user-first">First name</Label>
                  <Input
                    id="new-user-first"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    disabled={isCreating}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-user-last">Last name</Label>
                  <Input
                    id="new-user-last"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    disabled={isCreating}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-user-role">Role</Label>
                <Select
                  value={role}
                  onValueChange={(value) => setRole(value as UserRole)}
                  disabled={isCreating}
                >
                  <SelectTrigger id="new-user-role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="user">User</SelectItem>
                    <SelectItem value="staff">Staff</SelectItem>
                    <SelectItem value="superadmin">Superadmin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-user-password">Initial password</Label>
                <Input
                  id="new-user-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isCreating}
                />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={isCreating}>
                  {isCreating ? "Creating..." : "Create user"}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <div className="bg-card rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Email</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const isSelf = u.id === currentUserId;
              const isBusy = busyUserId === u.id;
              const fullName =
                [u.first_name, u.last_name].filter(Boolean).join(" ") || "—";
              return (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.email}</TableCell>
                  <TableCell>{fullName}</TableCell>
                  <TableCell>
                    <Select
                      value={u.role}
                      onValueChange={(value) =>
                        handleRoleChange(u, value as UserRole)
                      }
                      disabled={isSelf || isBusy}
                    >
                      <SelectTrigger
                        className="w-36"
                        aria-label={`Role for ${u.email}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="user">User</SelectItem>
                        <SelectItem value="staff">Staff</SelectItem>
                        <SelectItem value="superadmin">Superadmin</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Badge variant={u.is_active ? "default" : "secondary"}>
                      {u.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant={u.is_active ? "outline" : "default"}
                      size="sm"
                      disabled={isSelf || isBusy}
                      onClick={() => handleToggleActive(u)}
                    >
                      {u.is_active ? "Deactivate" : "Activate"}
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

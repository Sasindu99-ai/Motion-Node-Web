import { cookies } from "next/headers";

import { UsersManager } from "@/components/admin/users-manager";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getServerMe } from "@/lib/api/auth";
import { listServerUsers } from "@/lib/api/users";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();
  const me = await getServerMe(cookieHeader);

  if (!me || me.role !== "superadmin") {
    return (
      <Card className="max-w-lg">
        <CardHeader>
          <CardTitle>403 — Access Denied</CardTitle>
          <CardDescription>
            Only superadmins can manage MotionNode user accounts.
          </CardDescription>
        </CardHeader>
        <CardContent className="text-muted-foreground text-sm">
          Contact a project superadmin if you require elevated access.
        </CardContent>
      </Card>
    );
  }

  const users = (await listServerUsers(cookieHeader)) ?? [];

  return <UsersManager initialUsers={users} currentUserId={me.id} />;
}

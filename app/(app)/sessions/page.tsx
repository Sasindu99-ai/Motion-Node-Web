import { cookies } from "next/headers";

import { SessionsBrowser } from "@/components/sessions/sessions-browser";
import { getServerMe } from "@/lib/api/auth";
import { listServerDevices } from "@/lib/api/devices";
import { listServerSessions } from "@/lib/api/sessions";

export const dynamic = "force-dynamic";

export default async function SessionsPage() {
  const cookieStore = await cookies();
  const cookieHeader = cookieStore.toString();

  const [me, devices, sessions] = await Promise.all([
    getServerMe(cookieHeader),
    listServerDevices(cookieHeader),
    listServerSessions(cookieHeader, { limit: 100 }),
  ]);

  return (
    <SessionsBrowser
      initialSessions={sessions ?? []}
      devices={devices ?? []}
      currentUserRole={me?.role ?? "user"}
    />
  );
}

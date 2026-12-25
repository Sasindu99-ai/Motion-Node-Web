import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { getServerMe } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const cookieStore = await cookies();
  const user = await getServerMe(cookieStore.toString());

  if (user) {
    redirect("/dashboard");
  }
  redirect("/login");
}

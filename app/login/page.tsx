import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ApiHealthBadge } from "@/components/api-health-badge";
import { LoginForm } from "@/components/auth/login-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getServerMe } from "@/lib/api/auth";
import { getHealth } from "@/lib/api/health";
import { sanitizeNextPath } from "@/lib/auth/redirect";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const cookieStore = await cookies();
  const [user, health, params] = await Promise.all([
    getServerMe(cookieStore.toString()),
    getHealth(),
    searchParams,
  ]);

  if (user) {
    redirect(sanitizeNextPath(params.next));
  }

  return (
    <main className="bg-background flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle className="text-2xl">MotionNode</CardTitle>
          <CardDescription>
            Sign in to monitor devices and recording sessions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm nextPath={params.next} />
        </CardContent>
        <CardFooter className="text-muted-foreground flex items-center justify-between border-t pt-4 text-xs">
          <span>API Status</span>
          <ApiHealthBadge health={health} />
        </CardFooter>
      </Card>
    </main>
  );
}

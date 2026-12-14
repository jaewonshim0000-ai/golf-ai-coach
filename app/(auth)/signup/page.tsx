import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/auth-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/primitives";
import { mode } from "@/lib/db/repo";

export const metadata: Metadata = { title: "Create account" };
export const dynamic = "force-dynamic";

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  if (mode() === "setup") redirect("/setup");
  if (mode() === "demo") redirect("/practice");
  const wanted = (await searchParams).plan;
  const plan = wanted === "pro" ? "Pro" : wanted === "premium" ? "Premium" : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Create your account</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {plan ? (
          <p className="rounded-lg bg-surface-2 p-3 text-sm text-fg-muted">
            Create your account and set up your profile, then you can upgrade to {plan}.
          </p>
        ) : null}
        <AuthForm mode="signup" wantsPremium={plan !== null} />
        <p className="text-center text-xs text-fg-muted">
          Already have an account?{" "}
          <Link href="/login" className="text-accent hover:underline">
            Sign in
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { AuthForm } from "@/components/auth/auth-form";
import { AuthHeading } from "@/components/auth/heading";
import { authLink } from "@/components/auth/styles";
import { mode } from "@/lib/db/repo";
import { safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; next?: string }> }) {
  if (mode() === "setup") redirect("/setup");
  if (mode() === "demo") redirect("/home");
  const search = await searchParams;
  const initialError = search.error === "auth"
    ? "That sign-in link is invalid or has expired. Please try again."
    : null;

  return (
    <>
      <AuthHeading plain="Sign in to" accent="GolfDoc" />
      <AuthForm initialError={initialError} next={safeNext(search.next)} />
      <p className="text-center text-[14px] text-[#62665E]">
        <Link href="/reset" className={authLink}>Forgot your password?</Link>
      </p>
      <p className="text-center text-[14px] text-[#62665E]">
        No account yet? <Link href="/signup" className={authLink}>Create one</Link>
      </p>
    </>
  );
}

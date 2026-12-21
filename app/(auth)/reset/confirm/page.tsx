import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { ResetForm } from "@/components/auth/reset-form";
import { AuthHeading } from "@/components/auth/heading";
import { mode } from "@/lib/db/repo";

export const metadata: Metadata = { title: "New password" };
export const dynamic = "force-dynamic";

/**
 * Where the emailed link lands. The recovery session is already in the cookie
 * by the time this renders, because /auth/callback exchanged the code for it.
 */
export default function ResetConfirmPage() {
  if (mode() === "setup") redirect("/setup");
  if (mode() === "demo") redirect("/home");

  return (
    <>
      <AuthHeading plain="Choose a new" accent="password" />
      <ResetForm mode="confirm" />
    </>
  );
}

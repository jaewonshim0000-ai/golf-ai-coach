import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { AuthHeading } from "@/components/auth/heading";
import { ResetForm } from "@/components/auth/reset-form";
import { authLink } from "@/components/auth/styles";
import { mode } from "@/lib/db/repo";

export const metadata: Metadata = { title: "Reset password" };
export const dynamic = "force-dynamic";

export default function ResetPage() {
  if (mode() === "setup") redirect("/setup");
  if (mode() === "demo") redirect("/home");

  return (
    <>
      <AuthHeading plain="Reset your" accent="password" />
      <p className="text-[15px] leading-relaxed text-[#62665E]">
        We will email you a link. Open it on this device and you can set a new password.
      </p>
      <ResetForm mode="request" />
      <p className="text-center text-[14px] text-[#62665E]">
        <Link href="/login" className={authLink}>Back to sign in</Link>
      </p>
    </>
  );
}

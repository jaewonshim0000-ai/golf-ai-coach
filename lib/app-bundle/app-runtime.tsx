"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

import { browserClient } from "@/lib/db/supabase";

import { RESUME_KEY } from "./routes";
import { refreshData, setNavigator, setResuming } from "./runtime";


/** Mounted once at the root of the phone app (scripts/build-app.ts). */
export function AppRuntime() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    setNavigator((href) => router.push(href));
    const resume = sessionStorage.getItem(RESUME_KEY);
    if (resume) {
      sessionStorage.removeItem(RESUME_KEY);
      // The root page would send a signed-in player to /home meanwhile.
      setResuming(new URL(resume, window.location.href).pathname);
      router.replace(resume);
    }
    const sub = browserClient()?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") refreshData();
    });
    return () => sub?.data.subscription.unsubscribe();
  }, [router]);

  // A reload starts at "/"; anywhere else, it has arrived.
  useEffect(() => {
    if (pathname !== "/") setResuming(null);
  }, [pathname]);

  return null;
}

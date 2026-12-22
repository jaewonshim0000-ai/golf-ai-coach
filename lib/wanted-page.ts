import { headers } from "next/headers";

/** The page a signed-out player asked for (set in middleware.ts), to return to after sign-in. */
export async function wantedPage(): Promise<string | null> {
  return (await headers()).get("x-golfdoc-path");
}

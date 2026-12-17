import { redirect } from "next/navigation";

/** The old dashboard address: the home screen is /home now. */
export default function DashboardRedirect() {
  redirect("/home");
}

/** The phone app's lib/wanted-page (swapped in by the app build): no request to read, so sign-in opens Home. */
export async function wantedPage(): Promise<string | null> {
  return null;
}

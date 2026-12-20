"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, createContext, useContext, useEffect, useState, type ComponentType, type ReactNode } from "react";

import { paramsFor } from "./routes";
import { isResuming, useDataVersion } from "./runtime";

type View = (props: { params: Promise<Record<string, string>>; searchParams: Promise<Record<string, string>>; children?: ReactNode }) => ReactNode | Promise<ReactNode>;

const Children = createContext<ReactNode>(null);

/** Where a layout's page goes: the layout is loaded once and its children change under it. */
function Slot() {
  return <>{useContext(Children)}</>;
}

/**
 * One of the website's server pages or layouts, run on the phone. The view is
 * the page's own async function: called here, it reads through the
 * repository (lib/db/client.app.ts) and returns the page. It loads again when
 * the address or the player's data changes; redirect() and notFound() are
 * followed as the server would.
 */
type Props = {
  view: View;
  route: string;
  layout?: boolean;
  fallback?: ComponentType;
  notFound?: ComponentType;
  children?: ReactNode;
};

export function AppPage(props: Props) {
  // The address is only known on the phone, never while the build writes the page.
  const Fallback = props.fallback;
  return <Suspense fallback={Fallback ? <Fallback /> : null}><Loaded {...props} /></Suspense>;
}

function Loaded({ view, route, layout, fallback: Fallback, notFound: NotFound, children }: Props) {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const router = useRouter();
  const version = useDataVersion();
  // A layout ignores the address: only a page loads per address.
  const key = layout ? "" : `${pathname}?${search}`;
  const [shown, setShown] = useState<{ key: string; node: ReactNode }>();
  const [failure, setFailure] = useState<unknown>();

  useEffect(() => {
    let live = true;
    const props = {
      params: Promise.resolve(paramsFor(route, pathname)),
      searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(search))),
      children: layout ? <Slot /> : undefined,
    };
    Promise.resolve()
      .then(() => view(props))
      .then(
        (node) => live && setShown({ key, node }),
        (error: { digest?: unknown }) => {
          if (!live) return;
          const digest = typeof error?.digest === "string" ? error.digest : "";
          if (digest.startsWith("NEXT_REDIRECT;")) {
            if (!isResuming()) router.replace(digest.split(";")[2] ?? "/");
          }
          else if (digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;404")) setShown({ key, node: NotFound ? <NotFound /> : null });
          else setFailure(error ?? new Error("This screen could not load."));
        },
      );
    return () => {
      live = false;
    };
    // pathname and search are in key; route, view and layout never change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  // Thrown while rendering, so the nearest error.tsx shows it as on the website.
  if (failure) throw failure;
  const node = shown?.key === key ? shown.node : Fallback ? <Fallback /> : null;
  return layout ? <Children.Provider value={children}>{node}</Children.Provider> : <>{node}</>;
}

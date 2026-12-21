"use client";

import { useEffect, useState } from "react";

/**
 * A value the phone app asks the server for once a screen shows, such as the
 * coach's read-out; undefined while it is on its way, null if it can't come.
 */
export function useServerValue<T>(load: () => Promise<T | null>, key: string): T | null | undefined {
  const [value, setValue] = useState<{ key: string; value: T | null }>();
  useEffect(() => {
    let live = true;
    load().then(
      (result) => live && setValue({ key, value: result }),
      () => live && setValue({ key, value: null }),
    );
    return () => {
      live = false;
    };
    // load is a fresh closure each render; key says when it asks for something else.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return value?.key === key ? value.value : undefined;
}

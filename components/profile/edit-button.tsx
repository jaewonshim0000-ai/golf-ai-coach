"use client";

import type { ReactNode } from "react";

import { Button } from "@/components/ui/primitives";

/** Opens the folded profile form at one of its fields. */
export function EditButton({ field, children }: { field: string; children: ReactNode }) {
  return (
    <Button
      type="button"
      size="lg"
      variant="onHeroSolid"
      onClick={() => {
        const form = document.getElementById("edit-profile") as HTMLDetailsElement | null;
        if (!form) return;
        form.open = true;
        const input = form.querySelector<HTMLElement>(`[name="${field}"]`);
        input?.focus({ preventScroll: true });
        (input ?? form).scrollIntoView({ block: "center" });
      }}
    >
      {children}
    </Button>
  );
}

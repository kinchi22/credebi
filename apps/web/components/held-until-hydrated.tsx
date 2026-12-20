"use client";

import { LoaderIcon } from "@repo/ui";
import { useTranslations } from "next-intl";
import { type ReactNode } from "react";
import { useHydrated } from "./use-hydrated";

export function HeldUntilHydrated({
  children,
}: {
  readonly children: ReactNode;
}): ReactNode {
  const t = useTranslations();
  const hydrated = useHydrated();

  return (
    <>
      <div inert={!hydrated} className="contents">
        {children}
      </div>
      {hydrated ? null : (
        <>
          <div
            data-testid="loading-indicator"
            aria-hidden="true"
            className="loading-indicator absolute inset-0 flex items-center justify-center bg-surface/70"
          >
            <span className="animate-spin text-text motion-reduce:animate-none">
              <LoaderIcon />
            </span>
          </div>
          <p role="status" className="sr-only">
            {t("heldForm.loading")}
          </p>
        </>
      )}
    </>
  );
}

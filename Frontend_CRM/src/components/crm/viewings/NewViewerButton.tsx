/**
 * „Nowy oglądający” — przycisk na karcie oferty, otwiera okno umawiania oględzin.
 */
"use client";

import { useState } from "react";
import { UserPlus } from "@/components/crm/icons";
import { buttonClass } from "@/components/crm/ui";
import type { CrmViewing } from "@/lib/crm/viewings";
import { ViewingDialog } from "./ViewingDialog";
import { AnimatePresence } from "motion/react";

type NewViewerButtonProps = {
  propertyId: number;
  onCreated?: (viewing: CrmViewing) => void;
  className?: string;
};

export function NewViewerButton({
  propertyId,
  onCreated,
  className,
}: NewViewerButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={className ?? buttonClass("secondary", "sm")}
      >
        <UserPlus size={14} strokeWidth={1.75} aria-hidden />
        Nowy oglądający
      </button>
      <AnimatePresence>
        {open ? (
          <ViewingDialog
            key="viewing"
            propertyId={propertyId}
            onClose={() => setOpen(false)}
            onSaved={(v) => {
              setOpen(false);
              onCreated?.(v);
            }}
          />
        ) : null}
      </AnimatePresence>
    </>
  );
}

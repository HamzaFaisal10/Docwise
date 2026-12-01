"use client";

import { MoreHorizontal } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteDocument, setVisibility } from "../actions";

export function DocumentRowActions({ id, visibility, title }: { id: string; visibility: "staff" | "patient"; title: string }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <div className="relative inline-block text-left">
      <button
        type="button"
        aria-label={`Actions for ${title}`}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="rounded-md p-1.5 text-muted hover:bg-surface hover:text-ink"
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open ? (
        <div className="absolute right-0 z-10 mt-1 w-56 rounded-lg border border-line bg-white py-1 text-sm shadow-lg" onMouseLeave={() => setOpen(false)}>
          <button
            type="button"
            disabled={pending}
            onClick={() => start(async () => {
              await setVisibility(id, visibility === "patient" ? "staff" : "patient");
              setOpen(false);
            })}
            className="block w-full px-3 py-2 text-left hover:bg-surface"
          >
            {visibility === "patient" ? "Make staff only" : "Make patient-safe"}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (!confirm(`Delete “${title}” and all of its chunks? This cannot be undone.`)) return;
              start(async () => {
                await deleteDocument(id);
                setOpen(false);
              });
            }}
            className="block w-full px-3 py-2 text-left text-[#C92A2A] hover:bg-[#FFF5F5]"
          >
            Delete document
          </button>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { UploadDialog } from "./upload-dialog";
import { Button } from "@/components/ui";

export function UploadButton({
  collections,
  defaultCollectionId,
  label = "Upload documents",
  variant = "primary",
}: {
  collections: { id: string; name: string }[];
  defaultCollectionId?: string;
  label?: string;
  variant?: "primary" | "secondary";
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(params.get("upload") === "1");
  return (
    <>
      <Button type="button" variant={variant} onClick={() => setOpen(true)}>
        {label}
      </Button>
      {open ? (
        <UploadDialog
          collections={collections}
          defaultCollectionId={defaultCollectionId}
          onClose={() => {
            setOpen(false);
            if (params.get("upload")) router.replace(pathname);
          }}
        />
      ) : null}
    </>
  );
}

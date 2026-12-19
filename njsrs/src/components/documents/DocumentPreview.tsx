"use client";

import { useState } from "react";

export default function DocumentPreview({ id, name, contentType }: { id: string; name: string; contentType?: string | null }) {
  const [open, setOpen] = useState(false);
  const previewable = contentType === "application/pdf" || contentType?.startsWith("image/");
  return <div className="mt-2">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => setOpen((value) => !value)} className="border-2 border-brand bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-dark">{open ? "Hide preview" : "Preview"}</button>
      <a href={`/api/documents/${id}?download=1`} className="text-xs text-brand underline">Download</a>
    </div>
    {open && <div className="mt-3 overflow-hidden border-2 border-brand-pale bg-white">
      {previewable ? contentType === "application/pdf" ? <iframe src={`/api/documents/${id}`} title={`Preview of ${name}`} className="h-[min(70vh,620px)] w-full" /> : <img src={`/api/documents/${id}`} alt={`Preview of ${name}`} className="max-h-[min(70vh,620px)] w-full object-contain" /> : <p className="p-4 text-sm font-light">This file type cannot be previewed in the browser. Use Download to open it on your device.</p>}
    </div>}
  </div>;
}

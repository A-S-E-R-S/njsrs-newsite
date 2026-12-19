"use client";

import { useEffect, useState } from "react";

export default function DocumentPreview({ id, name, contentType }: { id: string; name: string; contentType?: string | null }) {
  const [open, setOpen] = useState(false);
  const previewable = contentType === "application/pdf" || contentType?.startsWith("image/");
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", closeOnEscape);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", closeOnEscape); document.body.style.overflow = previousOverflow; };
  }, [open]);
  return <div className="mt-2">
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" onClick={() => setOpen((value) => !value)} className="border-2 border-brand bg-brand px-3 py-1.5 text-xs font-medium text-white hover:bg-brand-dark">{open ? "Hide preview" : "Preview"}</button>
      <a href={`/api/documents/${id}?download=1`} className="text-xs text-brand underline">Download</a>
    </div>
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div className="flex h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-sm bg-white shadow-2xl" role="dialog" aria-modal="true" aria-label={`Preview of ${name}`}>
        <div className="flex shrink-0 items-center justify-between gap-4 border-b-2 border-brand-pale px-4 py-3 sm:px-6"><div className="min-w-0"><p className="truncate font-medium">{name}</p><p className="text-xs text-ink-soft">Document preview</p></div><button type="button" onClick={() => setOpen(false)} className="border-2 border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand hover:text-white" aria-label="Close document preview">Close</button></div>
        <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-2 sm:p-4">
          {previewable ? contentType === "application/pdf" ? <iframe src={`/api/documents/${id}`} title={`Preview of ${name}`} className="h-full min-h-[70vh] w-full bg-white" /> : <div className="flex min-h-full items-center justify-center bg-white p-2"><img src={`/api/documents/${id}`} alt={`Preview of ${name}`} className="max-h-full max-w-full object-contain" /></div> : <div className="flex h-full items-center justify-center bg-white p-6 text-center"><div><p className="font-medium">This file type cannot be previewed in the browser.</p><p className="mt-2 text-sm font-light">Download the file to open it on your device.</p><a href={`/api/documents/${id}?download=1`} className="mt-4 inline-block border-2 border-brand bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark">Download file</a></div></div>}
        </div>
      </div>
    </div>}
  </div>;
}

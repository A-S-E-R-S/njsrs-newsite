"use client";

import { useEffect, useState } from "react";

type Version = {
  id: string;
  name: string;
  contentType: string;
  sourceUrl?: string | null;
};

function Preview({ version }: { version: Version }) {
  if (version.sourceUrl) return <div className="flex h-full min-h-[65vh] items-center justify-center bg-white p-6 text-center"><a href={version.sourceUrl} target="_blank" rel="noreferrer" className="border-2 border-brand bg-brand px-4 py-2 font-medium text-white hover:bg-brand-dark">Open Google Slides link</a></div>;
  const previewable = version.contentType === "application/pdf" || version.contentType.startsWith("image/");
  if (!previewable) return <div className="flex h-full min-h-[65vh] items-center justify-center bg-white p-6 text-center"><div><p className="font-medium">This file type cannot be previewed here.</p><a href={`/api/documents/${version.id}?download=1`} className="mt-4 inline-block border-2 border-brand bg-brand px-4 py-2 font-medium text-white hover:bg-brand-dark">Download file</a></div></div>;
  return version.contentType === "application/pdf"
    ? <iframe src={`/api/documents/${version.id}`} title={`Preview of ${version.name}`} className="h-[65vh] w-full bg-white" />
    : <div className="flex h-[65vh] items-center justify-center bg-white p-2"><img src={`/api/documents/${version.id}`} alt={`Preview of ${version.name}`} className="max-h-full max-w-full object-contain" /></div>;
}

export default function DocumentVersionCompare({ current, previous, returnReason, studentNote }: { current: Version; previous: Version; returnReason?: string | null; studentNote?: string | null }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", close);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", close); document.body.style.overflow = previousOverflow; };
  }, [open]);
  return <>
    <button type="button" onClick={() => setOpen(true)} className="border-2 border-brand px-3 py-1.5 text-xs font-medium text-brand hover:bg-brand hover:text-white">Compare old/new</button>
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2 sm:p-5" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div className="flex max-h-[96vh] w-full max-w-[1500px] flex-col overflow-hidden bg-white shadow-2xl" role="dialog" aria-modal="true" aria-label="Compare document versions">
        <div className="flex items-center justify-between gap-4 border-b-2 border-brand-pale px-4 py-3"><div><h2 className="font-condensed text-xl uppercase text-brand">Compare document versions</h2><p className="text-xs text-ink-soft">Old and new versions are shown side by side.</p></div><button type="button" onClick={() => setOpen(false)} className="border-2 border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand hover:text-white">Close</button></div>
        <div className="grid gap-3 border-b-2 border-brand-pale bg-strip p-4 text-sm md:grid-cols-2"><div><strong className="font-medium">Reason returned to student:</strong><p className="mt-1 whitespace-pre-line font-light">{returnReason || "No return reason recorded."}</p></div><div><strong className="font-medium">Student&apos;s response:</strong><p className="mt-1 whitespace-pre-line font-light">{studentNote || "No student response recorded."}</p></div></div>
        <div className="grid min-h-0 gap-3 overflow-y-auto p-3 md:grid-cols-2"><section className="min-w-0 border-2 border-brand-pale"><h3 className="border-b-2 border-brand-pale px-3 py-2 text-sm font-medium">Previous version · {previous.name}</h3><Preview version={previous} /></section><section className="min-w-0 border-2 border-brand"><h3 className="border-b-2 border-brand px-3 py-2 text-sm font-medium text-brand">Current version · {current.name}</h3><Preview version={current} /></section></div>
      </div>
    </div>}
  </>;
}

"use client";

import { useEffect, useState } from "react";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { reviewSoaAction, unlockSoaAction } from "@/app/actions/documents-review";
import { Field, Select, Textarea } from "@/components/ui";

export default function SoaReviewModal({ chapter, id, status, studentContribution, outsideAssistance, aiDisclosure, mentorInvolved, mentorContribution, safetyEthics, reviewNotes }: { chapter: string; id: string; status: string; studentContribution: string | null; outsideAssistance: string | null; aiDisclosure: string | null; mentorInvolved: number; mentorContribution: string | null; safetyEthics: string | null; reviewNotes: string | null }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", close);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", close); document.body.style.overflow = previous; };
  }, [open]);
  return <>
    <button type="button" onClick={() => setOpen(true)} className="text-sm font-medium text-brand underline">Open SOA review</button>
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden bg-white shadow-2xl" role="dialog" aria-modal="true" aria-label="SOA review">
        <div className="flex items-center justify-between gap-4 border-b-2 border-brand-pale px-5 py-4"><div><h2 className="font-condensed text-xl uppercase text-brand">SOA review</h2><p className="text-xs text-ink-soft">Non-identifying project information for review</p></div><button type="button" onClick={() => setOpen(false)} className="border-2 border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand hover:text-white">Close</button></div>
        <div className="min-h-0 overflow-y-auto p-5 sm:p-6"><div className="grid gap-4 sm:grid-cols-2"><section><h3 className="font-medium">Student contribution</h3><p className="mt-1 whitespace-pre-line text-sm font-light">{studentContribution || "Not provided"}</p></section><section><h3 className="font-medium">Outside assistance</h3><p className="mt-1 whitespace-pre-line text-sm font-light">{outsideAssistance || "Not provided"}</p></section><section><h3 className="font-medium">AI or generative-tool use</h3><p className="mt-1 whitespace-pre-line text-sm font-light">{aiDisclosure || "Not provided"}</p></section><section><h3 className="font-medium">Safety and ethical requirements</h3><p className="mt-1 whitespace-pre-line text-sm font-light">{safetyEthics || "Not provided"}</p></section>{mentorInvolved ? <section className="sm:col-span-2"><h3 className="font-medium">Mentor contribution</h3><p className="mt-1 whitespace-pre-line text-sm font-light">{mentorContribution || "Not provided"}</p></section> : <p className="sm:col-span-2 text-sm font-light">No separate mentor reported; the SRA covers that assurance role.</p>}</div><ActionForm action={reviewSoaAction} className="mt-6 grid gap-3 border-t-2 border-brand-pale pt-5 sm:grid-cols-[180px_1fr_auto]"><input type="hidden" name="chapter" value={chapter} /><input type="hidden" name="id" value={id} /><Field label="Decision"><Select name="status" defaultValue={status === "pending" ? "under_review" : status}><option value="under_review">Under review</option><option value="needs_revision">Needs changes</option><option value="accepted">Accepted</option></Select></Field><Field label="Feedback" hint="Required when returning the SOA for changes."><Textarea name="reviewNotes" rows={3} defaultValue={reviewNotes ?? ""} /></Field><div className="self-end"><SubmitButton className="border-2 border-brand bg-brand px-4 py-2 font-medium text-white">Save review</SubmitButton></div></ActionForm><ActionForm action={unlockSoaAction} className="mt-3 border-t-2 border-brand-pale pt-4"><input type="hidden" name="chapter" value={chapter} /><input type="hidden" name="id" value={id} /><SubmitButton className="border-2 border-amber-600 px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50" confirm="Unlock only this SOA for one student correction? Other files will remain locked.">Unlock SOA for one correction</SubmitButton></ActionForm></div>
      </div>
    </div>}
  </>;
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { smallButtonClass } from "@/components/ui";
import { nextProctorPresenterAction, setProctorPhaseAction } from "@/app/actions/proctors";

type Props = { chapter: string; index: number; startedAt: string | null; phase: string; expectedMinutes: number; projectTitle: string | null; complete: boolean; format: string };
const phaseSeconds: Record<string, number> = { presentation: 600, judge_qa: 300, audience_qa: 180 };

export default function ProctorTimer({ chapter, index, startedAt, phase, expectedMinutes, projectTitle, complete, format }: Props) {
  const [now, setNow] = useState(Date.now());
  const alerted = useRef(false);
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(id); }, []);
  const elapsed = startedAt ? Math.max(0, (now - new Date(startedAt.replace(" ", "T") + (startedAt.endsWith("Z") ? "" : "Z")).getTime()) / 1000) : 0;
  const limit = phaseSeconds[phase] ?? expectedMinutes * 60;
  const remaining = Math.max(0, Math.ceil(limit - elapsed));
  const expired = !!startedAt && elapsed >= limit;
  const label = phase === "presentation" ? "Presentation" : phase === "judge_qa" ? "Judge-only Q&A" : phase === "audience_qa" ? "Audience Q&A" : "Stopped";
  useEffect(() => {
    if (expired && !alerted.current) { alerted.current = true; window.alert(`Time is up for ${label}. Tell the presenter to stop now.`); }
    if (!expired) alerted.current = false;
  }, [expired, label]);
  const display = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, "0")}`;
  const tone = expired ? "border-red-500 bg-red-50 text-red-900" : remaining <= 60 ? "border-amber-500 bg-amber-50 text-amber-900" : "border-brand bg-brand text-white";
  const phaseButtons = useMemo(() => format === "final" ? (phase === "presentation" ? ["judge_qa"] : []) : phase === "presentation" ? ["judge_qa", "audience_qa"] : phase === "judge_qa" ? ["audience_qa"] : [], [phase, format]);
  return <div className="space-y-4 border-2 border-brand-pale p-5">
    <div className={`flex flex-wrap items-center justify-between gap-4 border-2 p-4 ${tone}`}><div><p className="text-xs font-bold uppercase tracking-wide">{label}</p><p className="mt-1 text-5xl font-bold tabular-nums">{display}</p>{expired && <p className="mt-1 font-bold" role="alert">Time is up — tell the presenter to stop now.</p>}</div><div className="text-right text-sm"><p className="font-medium">{projectTitle ?? "No presenter selected"}</p><p>Presentation: 10 min · Judge Q&A: 5 min{format !== "final" ? " · Audience Q&A: 3 min" : " · No audience questions in the final round"}</p></div></div>
    <div className="flex flex-wrap gap-2">
      {!startedAt && !complete && <ActionForm action={setProctorPhaseAction} className="inline-flex"><input type="hidden" name="chapter" value={chapter} /><input type="hidden" name="index" value={index} /><input type="hidden" name="phase" value="presentation" /><SubmitButton className={smallButtonClass}>Start presentation</SubmitButton></ActionForm>}
      {phaseButtons.map((next) => <ActionForm key={next} action={setProctorPhaseAction} className="inline-flex"><input type="hidden" name="chapter" value={chapter} /><input type="hidden" name="index" value={index} /><input type="hidden" name="phase" value={next} /><SubmitButton className={smallButtonClass}>{next === "judge_qa" ? "Start judge Q&A" : "Start audience Q&A"}</SubmitButton></ActionForm>)}
      {startedAt && !complete && <ActionForm action={setProctorPhaseAction} className="inline-flex"><input type="hidden" name="chapter" value={chapter} /><input type="hidden" name="index" value={index} /><input type="hidden" name="phase" value="stopped" /><SubmitButton className={smallButtonClass}>Stop timer</SubmitButton></ActionForm>}
      {!complete && <ActionForm action={nextProctorPresenterAction} className="inline-flex"><input type="hidden" name="chapter" value={chapter} /><input type="hidden" name="index" value={index} /><SubmitButton className={smallButtonClass}>Next presenter →</SubmitButton></ActionForm>}
    </div>
  </div>;
}

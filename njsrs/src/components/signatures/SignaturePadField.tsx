"use client";

import { useEffect, useRef } from "react";
import SignaturePad from "signature_pad";

export default function SignaturePadField({ name = "signatureSvg" }: { name?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const strokesRef = useRef<ReturnType<SignaturePad["toData"]> | null>(null);
  const svgRef = useRef("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let pad: SignaturePad | null = null;
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const data = strokesRef.current ?? (pad && !pad.isEmpty() ? pad.toData() : null);
      pad?.off();
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = 180 * ratio;
      canvas.getContext("2d")?.scale(ratio, ratio);
      pad = new SignaturePad(canvas, { minWidth: 0.8, maxWidth: 2.2, penColor: "#172554" });
      const currentPad = pad;
      padRef.current = currentPad;
      if (data) currentPad.fromData(data);
      const persist = () => {
        if (currentPad.isEmpty()) return;
        strokesRef.current = currentPad.toData();
        svgRef.current = currentPad.toSVG();
        if (hiddenRef.current) hiddenRef.current.value = svgRef.current;
      };
      const restoreIfNeeded = () => {
        // Some browsers cancel an in-progress pointer stroke when the pointer
        // leaves the canvas. Never let that browser event erase a completed
        // signature that is already on the pad.
        persist();
        window.setTimeout(() => {
          if (currentPad.isEmpty() && strokesRef.current?.length) currentPad.fromData(strokesRef.current);
          if (hiddenRef.current && svgRef.current) hiddenRef.current.value = svgRef.current;
        }, 0);
      };
      currentPad.addEventListener("endStroke", persist);
      currentPad.addEventListener("afterUpdateStroke", persist);
      canvas.addEventListener("pointerleave", restoreIfNeeded);
      canvas.addEventListener("mouseleave", restoreIfNeeded);
      canvas.addEventListener("pointerup", persist);
      canvas.addEventListener("touchend", persist);
      (currentPad as SignaturePad & { __cleanup?: () => void }).__cleanup = () => {
        canvas.removeEventListener("pointerleave", restoreIfNeeded);
        canvas.removeEventListener("mouseleave", restoreIfNeeded);
        canvas.removeEventListener("pointerup", persist);
        canvas.removeEventListener("touchend", persist);
      };
    };
    resize();
    window.addEventListener("resize", resize);
    return () => { window.removeEventListener("resize", resize); (pad as (SignaturePad & { __cleanup?: () => void }) | null)?.__cleanup?.(); pad?.off(); padRef.current = null; };
  }, []);

  function clear() {
    padRef.current?.clear();
    strokesRef.current = null;
    svgRef.current = "";
    if (hiddenRef.current) hiddenRef.current.value = "";
  }

  return <div className="space-y-2">
    <div className="border-2 border-brand-pale bg-white"><canvas ref={canvasRef} className="block h-[180px] w-full touch-none" aria-label="Draw your signature" /></div>
    <input ref={hiddenRef} type="hidden" name={name} />
    <button type="button" onClick={clear} className="border border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand hover:text-white">Clear signature</button>
    <p className="text-xs font-light text-ink-soft">Draw your usual signature with your finger, mouse, or stylus. Your signature is stored as a secure SVG artifact.</p>
  </div>;
}

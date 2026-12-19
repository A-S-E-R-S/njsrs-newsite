"use client";

import { useEffect, useRef } from "react";
import SignaturePad from "signature_pad";

export default function SignaturePadField({ name = "signatureSvg" }: { name?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let pad: SignaturePad | null = null;
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const data = pad && !pad.isEmpty() ? pad.toData() : null;
      pad?.off();
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = 180 * ratio;
      canvas.getContext("2d")?.scale(ratio, ratio);
      pad = new SignaturePad(canvas, { minWidth: 0.8, maxWidth: 2.2, penColor: "#172554" });
      const currentPad = pad;
      padRef.current = currentPad;
      if (data) currentPad.fromData(data);
      currentPad.addEventListener("endStroke", () => { if (hiddenRef.current) hiddenRef.current.value = currentPad.toSVG(); });
    };
    resize();
    window.addEventListener("resize", resize);
    return () => { window.removeEventListener("resize", resize); pad?.off(); pad?.clear(); padRef.current = null; };
  }, []);

  function clear() {
    padRef.current?.clear();
    if (hiddenRef.current) hiddenRef.current.value = "";
  }

  return <div className="space-y-2">
    <div className="border-2 border-brand-pale bg-white"><canvas ref={canvasRef} className="block h-[180px] w-full touch-none" aria-label="Draw your signature" /></div>
    <input ref={hiddenRef} type="hidden" name={name} />
    <button type="button" onClick={clear} className="border border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand hover:text-white">Clear signature</button>
    <p className="text-xs font-light text-ink-soft">Draw your usual signature with your finger, mouse, or stylus. Your signature is stored as a secure SVG artifact.</p>
  </div>;
}

"use client";

import { useEffect, useRef } from "react";
import SignaturePad from "signature_pad";

export default function SignaturePadField({ name = "signatureSvg" }: { name?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const lastWidthRef = useRef(0);
  const lastSvgRef = useRef("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Keep one instance for the entire lifetime of this field. Recreating the
    // pad during browser resize interrupts pointer capture and can clear the
    // hidden SVG value or turn one continuous stroke into separate dots.
    const pad = new SignaturePad(canvas, {
      minWidth: 0.8,
      maxWidth: 2.2,
      penColor: "#172554",
    });
    padRef.current = pad;

    const syncHiddenInput = () => {
      if (!hiddenRef.current) return;
      if (!pad.isEmpty()) lastSvgRef.current = pad.toSVG();
      // A browser can report the canvas as empty for one frame when a pointer
      // is released outside it. Preserve the last real signature in that case.
      if (lastSvgRef.current) hiddenRef.current.value = lastSvgRef.current;
    };

    const resizeCanvas = () => {
      const width = canvas.offsetWidth;
      // Mobile browser chrome can fire resize while the user is drawing. A
      // height-only change must not reset the canvas mid-stroke.
      if (width <= 0 || width === lastWidthRef.current) return;
      lastWidthRef.current = width;

      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const data = pad.toData();
      canvas.width = width * ratio;
      canvas.height = 180 * ratio;
      canvas.getContext("2d")?.scale(ratio, ratio);
      pad.clear();
      if (data.length) pad.fromData(data);
      syncHiddenInput();
    };

    resizeCanvas();
    pad.addEventListener("endStroke", syncHiddenInput);
    window.addEventListener("resize", resizeCanvas);
    window.addEventListener("pointerup", syncHiddenInput);
    window.addEventListener("pointercancel", syncHiddenInput);
    window.addEventListener("mouseup", syncHiddenInput);
    window.addEventListener("touchend", syncHiddenInput);

    return () => {
      window.removeEventListener("resize", resizeCanvas);
      pad.removeEventListener("endStroke", syncHiddenInput);
      window.removeEventListener("pointerup", syncHiddenInput);
      window.removeEventListener("pointercancel", syncHiddenInput);
      window.removeEventListener("mouseup", syncHiddenInput);
      window.removeEventListener("touchend", syncHiddenInput);
      pad.off();
      padRef.current = null;
    };
  }, []);

  function clear() {
    padRef.current?.clear();
    lastSvgRef.current = "";
    if (hiddenRef.current) hiddenRef.current.value = "";
  }

  return <div className="space-y-2">
    <div className="border-2 border-brand-pale bg-white">
      <canvas ref={canvasRef} className="block h-[180px] w-full touch-none" aria-label="Draw your signature" />
    </div>
    <input ref={hiddenRef} type="hidden" name={name} />
    <button type="button" onClick={clear} className="border border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand hover:text-white">Clear signature</button>
    <p className="text-xs font-light text-ink-soft">Draw your usual signature with your finger, mouse, or stylus. Your signature is stored as a secure SVG artifact.</p>
  </div>;
}

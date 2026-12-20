"use client";

import { useEffect, useRef } from "react";
import SignaturePad from "signature_pad";

export default function SignaturePadField({ name = "signatureSvg" }: { name?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);
  const lastWidthRef = useRef(0);
  const drawingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pad = new SignaturePad(canvas, {
      minWidth: 0.8,
      maxWidth: 2.2,
      penColor: "#172554",
    });
    padRef.current = pad;

    const syncHiddenInput = () => {
      if (!hiddenRef.current) return;
      const svg = pad.isEmpty() ? "" : pad.toSVG();
      hiddenRef.current.value = svg;
      // This keeps browser-side form/validation integrations informed while
      // the server action still reads the native hidden input value directly.
      hiddenRef.current.dispatchEvent(new Event("input", { bubbles: true }));
    };

    const resizeCanvas = () => {
      const width = canvas.offsetWidth;
      if (width <= 0 || width === lastWidthRef.current || drawingRef.current) return;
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

    const beginStroke = () => { drawingRef.current = true; };
    const endStroke = () => {
      drawingRef.current = false;
      // SignaturePad has finalized its internal point data at this event.
      syncHiddenInput();
      resizeCanvas();
    };

    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(canvas);
    pad.addEventListener("beginStroke", beginStroke);
    pad.addEventListener("afterUpdateStroke", syncHiddenInput);
    pad.addEventListener("endStroke", endStroke);

    return () => {
      observer.disconnect();
      pad.removeEventListener("beginStroke", beginStroke);
      pad.removeEventListener("afterUpdateStroke", syncHiddenInput);
      pad.removeEventListener("endStroke", endStroke);
      pad.off();
      padRef.current = null;
    };
  }, []);

  function clear() {
    padRef.current?.clear();
    if (hiddenRef.current) {
      hiddenRef.current.value = "";
      hiddenRef.current.dispatchEvent(new Event("input", { bubbles: true }));
    }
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

"use client";

import { useEffect, useRef, useState } from "react";
import SignaturePad from "signature_pad";

export default function SignaturePadField({ name = "signatureSvg" }: { name?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const lastWidthRef = useRef(0);
  const drawingRef = useRef(false);
  const [svgValue, setSvgValue] = useState("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.width === lastWidthRef.current || drawingRef.current) return;
      lastWidthRef.current = rect.width;

      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const data = padRef.current?.toData() ?? [];
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(180 * ratio);
      canvas.getContext("2d")?.setTransform(ratio, 0, 0, ratio, 0, 0);

      if (padRef.current) {
        padRef.current.clear();
        if (data.length) padRef.current.fromData(data);
      }
    };

    // Establish the backing canvas dimensions before SignaturePad is created.
    resizeCanvas();
    const pad = new SignaturePad(canvas, {
      minWidth: 0.8,
      maxWidth: 2.2,
      penColor: "#172554",
    });
    padRef.current = pad;

    const beginStroke = () => { drawingRef.current = true; };
    const syncSvg = () => setSvgValue(pad.isEmpty() ? "" : pad.toSVG());
    const endStroke = () => {
      drawingRef.current = false;
      // Serialize only after SignaturePad has committed its internal points.
      resizeCanvas();
      syncSvg();
    };
    // SignaturePad installs its release listener dynamically after pointerdown.
    // Defer this fallback one task so its own handler commits the final points
    // first, while still covering browsers that do not deliver endStroke as
    // expected when the pointer is released inside the canvas.
    const deferredReleaseSync = () => window.setTimeout(syncSvg, 0);

    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(canvas);
    pad.addEventListener("beginStroke", beginStroke);
    pad.addEventListener("endStroke", endStroke);
    window.addEventListener("pointerup", deferredReleaseSync);
    window.addEventListener("pointercancel", deferredReleaseSync);
    window.addEventListener("mouseup", deferredReleaseSync);
    window.addEventListener("touchend", deferredReleaseSync);

    return () => {
      observer.disconnect();
      pad.removeEventListener("beginStroke", beginStroke);
      pad.removeEventListener("endStroke", endStroke);
      window.removeEventListener("pointerup", deferredReleaseSync);
      window.removeEventListener("pointercancel", deferredReleaseSync);
      window.removeEventListener("mouseup", deferredReleaseSync);
      window.removeEventListener("touchend", deferredReleaseSync);
      pad.off();
      padRef.current = null;
    };
  }, []);

  function clear() {
    padRef.current?.clear();
    setSvgValue("");
  }

  return <div className="space-y-2">
    <div className="border-2 border-brand-pale bg-white">
      <canvas ref={canvasRef} className="block h-[180px] w-full touch-none" aria-label="Draw your signature" />
    </div>
    <input type="hidden" name={name} value={svgValue} readOnly />
    <button type="button" onClick={clear} className="border border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand hover:text-white">Clear signature</button>
    <p className="text-xs font-light text-ink-soft">Draw your usual signature with your finger, mouse, or stylus. Your signature is stored as a secure SVG artifact.</p>
  </div>;
}

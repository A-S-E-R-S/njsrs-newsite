"use client";

import { useEffect, useRef, useState } from "react";
import SignaturePad from "signature_pad";

export default function SignaturePadField({ name = "signatureSvg", onChange }: { name?: string; onChange?: (svg: string) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const [svgValue, setSvgValue] = useState("");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pad = new SignaturePad(canvas, {
      minWidth: 0.8,
      maxWidth: 2.2,
      penColor: "#172554",
    });
    padRef.current = pad;

    let lastWidth = 0;
    const resizeCanvas = () => {
      const width = canvas.getBoundingClientRect().width;
      if (width <= 0 || width === lastWidth) return;
      lastWidth = width;

      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      // Copy the groups and points before clearing the canvas. Some versions
      // of signature_pad reuse their internal data array during clear().
      const data = pad.toData().map((group) => ({ ...group, points: [...group.points] }));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(180 * ratio);
      canvas.getContext("2d")?.setTransform(ratio, 0, 0, ratio, 0, 0);
      pad.clear();
      if (data.length) pad.fromData(data);
    };

    const syncSvg = () => {
      const svg = pad.toData().length ? pad.toSVG() : "";
      setSvgValue(svg);
      onChange?.(svg);
    };

    // The pad exists before the first sizing pass so initial and later sizing
    // use the same preservation path.
    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(canvas);
    pad.addEventListener("endStroke", syncSvg);

    return () => {
      observer.disconnect();
      pad.removeEventListener("endStroke", syncSvg);
      pad.off();
      padRef.current = null;
    };
  }, []);

  function clear() {
    padRef.current?.clear();
    setSvgValue("");
    onChange?.("");
  }

  return <div className="space-y-2">
    <div className="border-2 border-brand-pale bg-white">
      <canvas ref={canvasRef} className="block h-[180px] w-full touch-none" aria-labelledby="signature-pad-label" />
    </div>
    <input type="hidden" name={name} value={svgValue} readOnly />
    <button type="button" onClick={clear} className="border border-brand px-3 py-1.5 text-sm font-medium text-brand hover:bg-brand hover:text-white">Clear signature</button>
    <p className="text-xs font-light text-ink-soft">Draw your usual signature with your finger, mouse, or stylus. Your signature is stored as a secure SVG artifact.</p>
  </div>;
}

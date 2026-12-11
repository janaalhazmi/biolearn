"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Minus, Plus, RotateCcw, X } from "lucide-react";

/** Zoom & pan viewer for slide diagrams (wheel, buttons, drag, keyboard). */
export function ImageLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "+" || e.key === "=") setScale((s) => Math.min(5, s + 0.25));
      if (e.key === "-") setScale((s) => Math.max(1, s - 0.25));
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-black/90 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={alt}>
      <div className="flex items-center justify-between p-3 text-white">
        <p className="text-sm opacity-80">{Math.round(scale * 100)}% · drag to pan</p>
        <div className="flex gap-2">
          {[
            { icon: Minus, label: "Zoom out", fn: () => setScale((s) => Math.max(1, s - 0.5)) },
            { icon: Plus, label: "Zoom in", fn: () => setScale((s) => Math.min(5, s + 0.5)) },
            { icon: RotateCcw, label: "Reset", fn: () => { setScale(1); setOffset({ x: 0, y: 0 }); } },
            { icon: X, label: "Close", fn: onClose },
          ].map(({ icon: Icon, label, fn }) => (
            <button key={label} onClick={fn} aria-label={label} className="grid size-10 place-items-center rounded-xl bg-white/10 hover:bg-white/20"><Icon className="size-5" /></button>
          ))}
        </div>
      </div>
      <div
        className="flex flex-1 cursor-grab items-center justify-center overflow-hidden active:cursor-grabbing"
        onWheel={(e) => setScale((s) => Math.min(5, Math.max(1, s - e.deltaY * 0.002)))}
        onPointerDown={(e) => { drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
        onPointerMove={(e) => drag.current && setOffset({ x: e.clientX - drag.current.x, y: e.clientY - drag.current.y })}
        onPointerUp={() => (drag.current = null)}
        onDoubleClick={() => setScale((s) => (s > 1 ? 1 : 2.5))}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} draggable={false} className="max-h-full max-w-full select-none transition-transform duration-100" style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }} />
      </div>
    </div>,
    document.body,
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { GripVertical, Sparkles } from 'lucide-react';

interface ImageSplitCompareProps {
  leftPixels: number[];
  rightPixels: number[];
  width: number;
  height: number;
  leftLabel?: string;
  rightLabel?: string;
  rightCanvasRefExternal?: React.RefObject<HTMLCanvasElement | null>;
}

/** Aplica dithering 1-bit Atkinson sobre una copia RGBA para vista retro-digital (Ditther skill) */
function applyAtkinsonDitherRgba(rgba: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const buf = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const base = i * 4;
    buf[i] = 0.299 * (rgba[base] ?? 0) + 0.587 * (rgba[base + 1] ?? 0) + 0.114 * (rgba[base + 2] ?? 0);
  }
  const out = new Uint8ClampedArray(rgba.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const oldVal = buf[i] ?? 0;
      const newVal = oldVal >= 128 ? 255 : 0;
      const err = (oldVal - newVal) / 8;

      const outBase = i * 4;
      out[outBase] = newVal;
      out[outBase + 1] = newVal === 255 ? 245 : 10;
      out[outBase + 2] = newVal === 255 ? 225 : 14;
      out[outBase + 3] = 255;

      const offsets: [number, number][] = [
        [x + 1, y],
        [x + 2, y],
        [x - 1, y + 1],
        [x, y + 1],
        [x + 1, y + 1],
        [x, y + 2],
      ];
      for (const [nx, ny] of offsets) {
        if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          const nIdx = ny * w + nx;
          buf[nIdx] = (buf[nIdx] ?? 0) + err;
        }
      }
    }
  }
  return out;
}

/**
 * Comparador Split-Wipe arrastrable estilo NVIDIA Playground.
 * Permite deslizar en vivo sobre Original vs. Reconstruida (+ modo Atkinson Dither 1-bit).
 */
export function ImageSplitCompare({
  leftPixels,
  rightPixels,
  width,
  height,
  leftLabel = 'Original TX',
  rightLabel = 'Reconstruida RX',
  rightCanvasRefExternal,
}: ImageSplitCompareProps) {
  const [splitPct, setSplitPct] = useState(50);
  const [ditherPreview, setDitherPreview] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const leftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const localRightRef = useRef<HTMLCanvasElement | null>(null);
  const rightCanvasRef = rightCanvasRefExternal ?? localRightRef;

  useEffect(() => {
    const leftC = leftCanvasRef.current;
    if (leftC && leftPixels.length > 0) {
      leftC.width = width;
      leftC.height = height;
      const ctx = leftC.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(width, height);
        img.data.set(new Uint8ClampedArray(leftPixels));
        ctx.putImageData(img, 0, 0);
      }
    }

    const rightC = rightCanvasRef.current;
    if (rightC && rightPixels.length > 0) {
      rightC.width = width;
      rightC.height = height;
      const ctx = rightC.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(width, height);
        const raw = new Uint8ClampedArray(rightPixels);
        img.data.set(ditherPreview ? applyAtkinsonDitherRgba(raw, width, height) : raw);
        ctx.putImageData(img, 0, 0);
      }
    }
  }, [leftPixels, rightPixels, width, height, ditherPreview, rightCanvasRef]);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.min(96, Math.max(4, pct)));
  };

  return (
    <div className="double-bezel-shell">
      <div className="double-bezel-core p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-cyan-300">
              {leftLabel}
            </span>
            <span className="text-zinc-600">↔</span>
            <span className="rounded-md bg-[#ff5500]/15 px-2 py-0.5 text-[#ff884d]">
              {ditherPreview ? 'Atkinson 1-bit Dither' : rightLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDitherPreview((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[10px] uppercase tracking-wider transition active:scale-[0.98] ${
              ditherPreview
                ? 'border-[#ff5500]/50 bg-[#ff5500]/15 text-[#ff884d]'
                : 'border-white/10 bg-zinc-950 text-zinc-400 hover:border-white/25 hover:text-zinc-200'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            {ditherPreview ? 'Ver Color Real' : 'Modo 1-Bit Dither'}
          </button>
        </div>

        <div
          ref={containerRef}
          onPointerMove={(e) => {
            if (e.buttons === 1) updateFromClientX(e.clientX);
          }}
          onPointerDown={(e) => updateFromClientX(e.clientX)}
          className="relative mx-auto aspect-square w-full max-w-[300px] cursor-ew-resize touch-none overflow-hidden rounded-xl border border-white/10 bg-black select-none"
        >
          {/* Capa derecha (Reconstruida) */}
          <canvas
            ref={rightCanvasRef}
            className="absolute inset-0 h-full w-full [image-rendering:pixelated]"
          />

          {/* Capa izquierda (Original recortada por splitPct) */}
          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
          >
            <canvas
              ref={leftCanvasRef}
              className="h-full w-full [image-rendering:pixelated]"
            />
          </div>

          {/* Línea divisoria y tirador táctil */}
          <div
            className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-white/80 shadow-[0_0_12px_rgba(255,255,255,0.6)]"
            style={{ left: `${splitPct}%` }}
          >
            <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/30 bg-zinc-950/90 text-white shadow-lg">
              <GripVertical className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

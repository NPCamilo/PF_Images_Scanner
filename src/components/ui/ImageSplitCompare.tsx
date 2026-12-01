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
  leftSourceUrl?: string | null;
  rightCanvasRefExternal?: React.RefObject<HTMLCanvasElement | null>;
}

/** Aplica dithering 1-bit Atkinson sobre una copia RGBA para vista retro-digital */
function applyAtkinsonDitherRgba(rgba: Uint8ClampedArray, w: number, h: number): Uint8ClampedArray {
  const buf = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const base = i * 4;
    buf[i] =
      0.299 * (rgba[base] ?? 0) +
      0.587 * (rgba[base + 1] ?? 0) +
      0.114 * (rgba[base + 2] ?? 0);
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
      out[outBase + 1] = newVal === 255 ? 245 : 12;
      out[outBase + 2] = newVal === 255 ? 228 : 16;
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
 * Comparador Split-Wipe abierto sin caja pesada exterior.
 */
export function ImageSplitCompare({
  leftPixels,
  rightPixels,
  width,
  height,
  leftLabel = 'Original TX',
  rightLabel = 'Reconstruida RX',
  leftSourceUrl = null,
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
  }, [leftPixels, rightPixels, width, height, ditherPreview, leftSourceUrl, rightCanvasRef]);

  const updateFromClientX = (clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.min(96, Math.max(4, pct)));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
          <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--tx-color)]" aria-hidden="true" />
            {leftLabel}
          </span>
          <span className="text-[var(--text-secondary)]" aria-hidden="true">
            ↔
          </span>
          <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
            <span className="h-2.5 w-2.5 rounded-xs bg-[var(--rx-stroke)]" aria-hidden="true" />
            {ditherPreview ? 'Atkinson 1-bit Dither' : rightLabel}
          </span>
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            {width}×{height} px
          </span>
        </div>

        <button
          type="button"
          onClick={() => setDitherPreview((v) => !v)}
          aria-pressed={ditherPreview}
          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors active:scale-[0.98] ${
            ditherPreview
              ? 'border-[var(--accent)] bg-[#ff6b1a] font-semibold text-[#09090b]'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {ditherPreview ? 'Ver Color Real' : 'Modo 1-Bit Dither'}
        </button>
      </div>

      <div className="flex justify-center rounded-xl bg-[var(--surface-elevated)]/70 p-4 sm:p-5">
        <div
          ref={containerRef}
          role="slider"
          tabIndex={0}
          aria-label="Deslizador de comparación entre imagen original y reconstruida"
          aria-valuemin={4}
          aria-valuemax={96}
          aria-valuenow={Math.round(splitPct)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setSplitPct((v) => Math.max(4, v - 5));
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              setSplitPct((v) => Math.min(96, v + 5));
            }
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) updateFromClientX(e.clientX);
          }}
          onPointerDown={(e) => updateFromClientX(e.clientX)}
          className="relative aspect-square w-full max-w-[300px] cursor-ew-resize touch-none overflow-hidden rounded-lg border border-[var(--border-strong)] bg-[var(--canvas-bg)] select-none"
        >
          <canvas
            ref={rightCanvasRef}
            className="absolute inset-0 h-full w-full [image-rendering:pixelated]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2 top-2 rounded bg-[#09090b]/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#f4f4f5] backdrop-blur-xs"
          >
            {ditherPreview ? '1-Bit Dither' : rightLabel}
          </span>

          <div
            className="absolute inset-0 overflow-hidden"
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
          >
            {leftSourceUrl ? (
              <img
                src={leftSourceUrl}
                alt=""
                draggable={false}
                className="h-full w-full object-fill"
              />
            ) : (
              <canvas
                ref={leftCanvasRef}
                className="h-full w-full [image-rendering:pixelated]"
              />
            )}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-2 top-2 rounded bg-[#09090b]/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#f4f4f5] backdrop-blur-xs"
            >
              {leftLabel}
            </span>
          </div>

          <div
            className="pointer-events-none absolute bottom-0 top-0 w-0.5 bg-[#ff6b1a] shadow-[0_0_0_1px_rgba(9,9,11,0.45)]"
            style={{ left: `${splitPct}%` }}
          >
            <div className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text-primary)] shadow-md">
              <GripVertical className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

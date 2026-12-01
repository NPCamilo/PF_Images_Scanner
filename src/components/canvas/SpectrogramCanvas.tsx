'use client';

import { useEffect, useRef } from 'react';
import { readCanvasPalette, useCanvasThemeTick } from '@/lib/canvasTheme';

interface SpectrogramCanvasProps {
  powerDb: number[][];
  maxFreqHz: number;
  durationSec: number;
}

function dbToColor(db: number): [number, number, number] {
  const t = Math.max(0, Math.min(1, (db + 90) / 90));
  const r = Math.round(255 * Math.pow(t, 1.3));
  const g = Math.round(255 * Math.sin(t * Math.PI * 0.85) * 0.85);
  const b = Math.round(255 * (1 - t) * 0.55 * Math.sqrt(t));
  return [r, g, b];
}

export function SpectrogramCanvas({ powerDb, maxFreqHz, durationSec }: SpectrogramCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeTick = useCanvasThemeTick();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pal = readCanvasPalette();
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width <= 0 || height <= 0) return;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, width, height);

    const padL = 54;
    const padR = 14;
    const padT = 28;
    const padB = 26;
    const plotW = Math.max(10, width - padL - padR);
    const plotH = Math.max(10, height - padT - padB);

    const numFrames = powerDb.length;
    const numBins = powerDb[0]?.length ?? 0;
    if (numFrames > 0 && numBins > 0) {
      const cellW = plotW / numFrames;
      const cellH = plotH / numBins;
      for (let tIdx = 0; tIdx < numFrames; tIdx++) {
        const frame = powerDb[tIdx];
        if (!frame) continue;
        for (let fIdx = 0; fIdx < numBins; fIdx++) {
          const [r, g, b] = dbToColor(frame[fIdx] ?? -90);
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          const x = padL + tIdx * cellW;
          const y = padT + plotH - (fIdx + 1) * cellH;
          ctx.fillRect(x, y, Math.ceil(cellW), Math.ceil(cellH));
        }
      }
    }

    ctx.font = `12px ${pal.monoFont}`;
    ctx.fillStyle = pal.text;
    ctx.fillText(`${maxFreqHz.toFixed(0)} Hz`, 4, padT + 10);
    ctx.fillText('0 Hz', 4, padT + plotH);
    ctx.fillText('0 ms', padL, height - 6);
    const durLabel = `${(durationSec * 1000).toFixed(1)} ms`;
    const m = ctx.measureText(durLabel);
    ctx.fillText(durLabel, width - padR - m.width, height - 6);

    ctx.fillStyle = pal.title;
    ctx.fillText('Espectrograma STFT (Tiempo-Frecuencia)', padL, 16, width - padL - padR);
  }, [powerDb, maxFreqHz, durationSec, themeTick]);

  return (
    <canvas
      ref={canvasRef}
      className="h-56 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas-bg)]"
    />
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { readCanvasPalette, useCanvasThemeTick } from '@/lib/canvasTheme';

interface OscilloscopeCanvasProps {
  samples: number[];
  quantized?: number[];
  sampledTimes?: number[];
  sampledValues?: number[];
  fs: number;
  title?: string;
  enableTimeZoom?: boolean;
  defaultWindowMs?: 5 | 15 | 40 | 80 | 'all';
}

const ZOOM_OPTIONS: Array<{ value: 5 | 15 | 40 | 80 | 'all'; label: string }> = [
  { value: 5, label: '5 ms' },
  { value: 15, label: '15 ms' },
  { value: 40, label: '40 ms' },
  { value: 80, label: '80 ms' },
  { value: 'all', label: 'Todo' },
];

export function OscilloscopeCanvas({
  samples,
  quantized,
  sampledTimes,
  sampledValues,
  fs,
  title = 'Dominio del Tiempo: x(t) y Muestras x[n]',
  enableTimeZoom = true,
  defaultWindowMs = 15,
}: OscilloscopeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeTick = useCanvasThemeTick();
  const totalDurMs = samples.length > 0 && fs > 0 ? (samples.length / fs) * 1000 : 0;
  const [windowMs, setWindowMs] = useState<5 | 15 | 40 | 80 | 'all'>(defaultWindowMs);

  const effectiveSamplesCount = (() => {
    if (!enableTimeZoom || windowMs === 'all' || fs <= 0) return samples.length;
    const requested = Math.max(16, Math.round((windowMs / 1000) * fs));
    return Math.min(samples.length, requested);
  })();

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

    const padL = 52;
    const padR = 14;
    const padT = 28;
    const padB = 26;
    const plotW = Math.max(10, width - padL - padR);
    const plotH = Math.max(10, height - padT - padB);

    // Rejilla técnica adaptativa al tema
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const y = padT + (plotH * g) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
    }

    const midY = padT + plotH / 2;
    ctx.strokeStyle = pal.axis;
    ctx.beginPath();
    ctx.moveTo(padL, midY);
    ctx.lineTo(width - padR, midY);
    ctx.stroke();

    const visibleSamples = samples.slice(0, effectiveSamplesCount);
    if (visibleSamples.length === 0) return;

    let maxAbs = 1e-6;
    for (let i = 0; i < visibleSamples.length; i++) {
      maxAbs = Math.max(maxAbs, Math.abs(visibleSamples[i] ?? 0));
    }
    const yScale = (plotH * 0.42) / maxAbs;

    // Decimación visual Min-Max para señales largas o línea directa cuando está con zoom
    const step = Math.max(1, Math.floor(visibleSamples.length / plotW));
    ctx.strokeStyle = pal.curveA;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    if (visibleSamples.length <= plotW * 2) {
      for (let i = 0; i < visibleSamples.length; i++) {
        const x = padL + (i / Math.max(1, visibleSamples.length - 1)) * plotW;
        const y = midY - (visibleSamples[i] ?? 0) * yScale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
    } else {
      for (let px = 0; px < plotW; px++) {
        const idx = Math.min(visibleSamples.length - 1, Math.floor((px / plotW) * visibleSamples.length));
        let minV = visibleSamples[idx] ?? 0;
        let maxV = minV;
        for (let s = 0; s < step && idx + s < visibleSamples.length; s++) {
          const val = visibleSamples[idx + s] ?? 0;
          if (val < minV) minV = val;
          if (val > maxV) maxV = val;
        }
        const x = padL + px;
        const y1 = midY - maxV * yScale;
        const y2 = midY - minV * yScale;
        if (px === 0) ctx.moveTo(x, y1);
        else {
          ctx.lineTo(x, y1);
          if (step > 1) ctx.lineTo(x, y2);
        }
      }
    }
    ctx.stroke();

    // Superposición PCM / DAC reconstruida
    const visibleQuant = quantized?.slice(0, effectiveSamplesCount);
    if (visibleQuant && visibleQuant.length > 0 && visibleQuant.length <= 1200) {
      ctx.strokeStyle = pal.curveB;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const denseSmooth = visibleQuant.length > 260;
      for (let i = 0; i < visibleQuant.length; i++) {
        const x = padL + (i / Math.max(1, visibleQuant.length - 1)) * plotW;
        const y = midY - (visibleQuant[i] ?? 0) * yScale;
        if (i === 0) ctx.moveTo(x, y);
        else if (denseSmooth) {
          ctx.lineTo(x, y);
        } else {
          const prevY = midY - (visibleQuant[i - 1] ?? 0) * yScale;
          ctx.lineTo(x, prevY);
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    }

    // Marcadores discretos x[n] dentro de la ventana de tiempo visible
    const visibleDurSec = visibleSamples.length / Math.max(1, fs);
    if (sampledTimes && sampledValues) {
      ctx.fillStyle = pal.curveB;
      let drawn = 0;
      for (let i = 0; i < sampledValues.length; i++) {
        const t = sampledTimes[i] ?? 0;
        if (t > visibleDurSec) break;
        if (drawn > 180) break;
        const x = padL + (t / Math.max(1e-9, visibleDurSec)) * plotW;
        const y = midY - (sampledValues[i] ?? 0) * yScale;
        ctx.beginPath();
        ctx.arc(x, y, 2.5, 0, Math.PI * 2);
        ctx.fill();
        drawn++;
      }
    }

    ctx.font = `12px ${pal.monoFont}`;
    ctx.fillStyle = pal.text;
    ctx.fillText(`+${maxAbs.toFixed(2)}`, 6, padT + 8);
    ctx.fillText('0.00', 6, midY + 4);
    ctx.fillText(`-${maxAbs.toFixed(2)}`, 6, padT + plotH);

    const durMsStr = (visibleDurSec * 1000).toFixed(1);
    ctx.fillText('0 ms', padL, height - 6);
    const rightLabel = enableTimeZoom
      ? `${durMsStr} ms · Ts=${((1 / Math.max(1, fs)) * 1000).toFixed(3)} ms`
      : `${visibleSamples.length} muestras`;
    const m = ctx.measureText(rightLabel);
    ctx.fillText(rightLabel, Math.max(padL + 60, width - padR - m.width), height - 6);

    ctx.fillStyle = pal.title;
    ctx.fillText(title, padL, 16, width - padL - padR);
  }, [samples, quantized, sampledTimes, sampledValues, fs, title, effectiveSamplesCount, enableTimeZoom, themeTick]);

  return (
    <div className="space-y-2">
      {enableTimeZoom && totalDurMs > 8 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs text-[var(--text-secondary)]">
            Ventana temporal
          </span>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Zoom de ventana temporal">
            {ZOOM_OPTIONS.map((opt) => {
              const active = windowMs === opt.value;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => setWindowMs(opt.value)}
                  aria-pressed={active}
                  className={`min-h-[44px] rounded-md px-2.5 font-mono text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--text-primary)] text-[var(--surface)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="h-56 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas-bg)]"
      />
    </div>
  );
}

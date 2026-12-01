'use client';

import { useEffect, useRef } from 'react';
import { readCanvasPalette, useCanvasThemeTick } from '@/lib/canvasTheme';

interface SpectrumCanvasProps {
  frequencies: number[];
  magnitudesDb: number[];
  nyquistMinimumHz?: number;
  effectiveFs?: number;
  aliasFrequencyHz?: number | null;
  bandwidthHz?: number;
}

export function SpectrumCanvas({
  frequencies,
  magnitudesDb,
  nyquistMinimumHz,
  effectiveFs,
  aliasFrequencyHz,
  bandwidthHz,
}: SpectrumCanvasProps) {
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

    const padL = 52;
    const padR = 14;
    const padT = 28;
    const padB = 26;
    const plotW = Math.max(10, width - padL - padR);
    const plotH = Math.max(10, height - padT - padB);

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    for (let g = 0; g <= 4; g++) {
      const y = padT + (plotH * g) / 4;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(width - padR, y);
      ctx.stroke();
    }

    if (frequencies.length === 0 || magnitudesDb.length === 0) return;
    const maxFreq = frequencies[frequencies.length - 1] || 1;

    if (bandwidthHz && bandwidthHz > 0) {
      const bwX = padL + Math.min(1, bandwidthHz / maxFreq) * plotW;
      ctx.fillStyle = pal.bg === '#ffffff' ? 'rgba(4, 120, 87, 0.08)' : 'rgba(52, 211, 153, 0.10)';
      ctx.fillRect(padL, padT, bwX - padL, plotH);
    }

    ctx.strokeStyle = pal.curveC;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    for (let i = 0; i < frequencies.length; i++) {
      const f = frequencies[i] ?? 0;
      const db = Math.max(-120, Math.min(0, magnitudesDb[i] ?? -120));
      const x = padL + (f / maxFreq) * plotW;
      const y = padT + ((-db) / 120) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    if (effectiveFs && effectiveFs / 2 <= maxFreq) {
      const nyqX = padL + ((effectiveFs / 2) / maxFreq) * plotW;
      ctx.strokeStyle = pal.curveB;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(nyqX, padT);
      ctx.lineTo(nyqX, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.font = `12px ${pal.monoFont}`;
    if (aliasFrequencyHz !== null && aliasFrequencyHz !== undefined && aliasFrequencyHz <= maxFreq) {
      const alX = padL + (aliasFrequencyHz / maxFreq) * plotW;
      ctx.strokeStyle = pal.alias;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(alX, padT);
      ctx.lineTo(alX, padT + plotH);
      ctx.stroke();
      ctx.fillStyle = pal.alias;
      ctx.fillText(`ALIAS ${aliasFrequencyHz.toFixed(1)} Hz`, Math.min(width - 130, alX + 6), padT + 18);
    }

    ctx.fillStyle = pal.text;
    ctx.fillText('0 dB', 6, padT + 8);
    ctx.fillText('-60', 6, padT + plotH / 2 + 4);
    ctx.fillText('-120', 6, padT + plotH);
    ctx.fillText('0 Hz', padL, height - 6);
    const maxFText = `${maxFreq.toFixed(0)} Hz`;
    const m = ctx.measureText(maxFText);
    ctx.fillText(maxFText, width - padR - m.width, height - 6);

    ctx.fillStyle = pal.title;
    const nyqLabel = nyquistMinimumHz ? ` · NQS mín=${nyquistMinimumHz.toFixed(0)} Hz` : '';
    ctx.fillText(`Espectro FFT |X(f)|${nyqLabel}`, padL, 16, width - padL - padR);
  }, [frequencies, magnitudesDb, nyquistMinimumHz, effectiveFs, aliasFrequencyHz, bandwidthHz, themeTick]);

  return (
    <canvas
      ref={canvasRef}
      className="h-56 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas-bg)]"
    />
  );
}

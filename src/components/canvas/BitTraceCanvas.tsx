'use client';

import { useEffect, useRef } from 'react';
import { readCanvasPalette, useCanvasThemeTick } from '@/lib/canvasTheme';

interface BitTraceCanvasProps {
  waveform: number[];
  bits: number[];
  coding: string;
}

export function BitTraceCanvas({ waveform, bits, coding }: BitTraceCanvasProps) {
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

    const padL = 42;
    const padR = 14;
    const padT = 34;
    const padB = 22;
    const plotW = Math.max(10, width - padL - padR);
    const plotH = Math.max(10, height - padT - padB);
    const midY = padT + plotH / 2;

    const previewBitCount = Math.min(28, bits.length);
    const spb = bits.length > 0 ? Math.max(1, Math.floor(waveform.length / bits.length)) : 1;
    const maxWaveLen = previewBitCount * spb;

    ctx.font = `12px ${pal.monoFont}`;
    if (previewBitCount > 0 && maxWaveLen > 0) {
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      for (let b = 0; b < previewBitCount; b++) {
        const x = padL + (b / previewBitCount) * plotW;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
        ctx.fillStyle = bits[b] === 1 ? pal.curveA : pal.text;
        ctx.fillText(String(bits[b] ?? 0), x + 3, padT - 6);
      }

      ctx.strokeStyle = pal.curveD;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const yScale = plotH * 0.4;
      for (let i = 0; i < maxWaveLen; i++) {
        const x = padL + (i / Math.max(1, maxWaveLen - 1)) * plotW;
        const y = midY - (waveform[i] ?? 0) * yScale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.fillStyle = pal.text;
    ctx.fillText('+1V', 6, padT + 10);
    ctx.fillText(' 0V', 6, midY + 4);
    ctx.fillText('-1V', 6, padT + plotH);
    ctx.fillStyle = pal.title;
    ctx.fillText(
      `Traza Banda Base (${coding.toUpperCase()} · ${previewBitCount} bits)`,
      padL,
      15,
      width - padL - padR
    );
  }, [waveform, bits, coding, themeTick]);

  return (
    <canvas
      ref={canvasRef}
      className="h-44 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas-bg)]"
    />
  );
}

'use client';

import { useEffect, useRef } from 'react';
import { readCanvasPalette, useCanvasThemeTick } from '@/lib/canvasTheme';

interface EyeDiagramCanvasProps {
  traces: number[][];
  scheme: string;
}

export function EyeDiagramCanvas({ traces, scheme }: EyeDiagramCanvasProps) {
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

    const padL = 38;
    const padR = 14;
    const padT = 28;
    const padB = 26;
    const plotW = Math.max(10, width - padL - padR);
    const plotH = Math.max(10, height - padT - padB);
    const midY = padT + plotH / 2;

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, midY);
    ctx.lineTo(width - padR, midY);
    ctx.moveTo(padL + plotW / 2, padT);
    ctx.lineTo(padL + plotW / 2, padT + plotH);
    ctx.stroke();

    let maxAbs = 1.2;
    for (const tr of traces) {
      for (const v of tr) {
        maxAbs = Math.max(maxAbs, Math.abs(v));
      }
    }
    const yScale = (plotH * 0.42) / maxAbs;

    ctx.strokeStyle = pal.curveC;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 1.3;
    for (const tr of traces) {
      if (tr.length < 2) continue;
      ctx.beginPath();
      for (let i = 0; i < tr.length; i++) {
        const x = padL + (i / (tr.length - 1)) * plotW;
        const y = midY - (tr[i] ?? 0) * yScale;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    ctx.font = `12px ${pal.monoFont}`;
    ctx.fillStyle = pal.text;
    ctx.fillText('0', padL, height - 6);
    ctx.fillText('Tb', padL + plotW / 2 - 8, height - 6);
    ctx.fillText('2Tb', width - 36, height - 6);
    ctx.fillStyle = pal.title;
    ctx.fillText(`Diagrama de Ojo (${scheme} · ${traces.length} trazas)`, padL, 16, width - padL - padR);
  }, [traces, scheme, themeTick]);

  return (
    <canvas
      ref={canvasRef}
      className="h-56 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas-bg)]"
    />
  );
}

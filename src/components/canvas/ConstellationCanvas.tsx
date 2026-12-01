'use client';

import { useEffect, useRef } from 'react';
import { readCanvasPalette, useCanvasThemeTick } from '@/lib/canvasTheme';

interface ConstellationCanvasProps {
  rxPoints: [number, number][];
  idealPoints: [number, number][];
  scheme: string;
}

export function ConstellationCanvas({
  rxPoints,
  idealPoints,
  scheme,
}: ConstellationCanvasProps) {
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

    const cx = width / 2;
    const cy = height / 2 + 8;
    const radius = Math.min(width, height) * 0.34;

    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(16, cy);
    ctx.lineTo(width - 16, cy);
    ctx.moveTo(cx, 30);
    ctx.lineTo(cx, height - 16);
    ctx.stroke();

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = pal.axis;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = pal.curveA;
    ctx.globalAlpha = 0.65;
    for (const [iVal, qVal] of rxPoints) {
      const x = cx + iVal * radius;
      const y = cy - qVal * radius;
      ctx.beginPath();
      ctx.arc(x, y, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.strokeStyle = pal.curveB;
    ctx.lineWidth = 2.2;
    for (const [iVal, qVal] of idealPoints) {
      const x = cx + iVal * radius;
      const y = cy - qVal * radius;
      ctx.beginPath();
      ctx.arc(x, y, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.font = `12px ${pal.monoFont}`;
    ctx.fillStyle = pal.text;
    ctx.fillText('Q', cx + 8, 36);
    ctx.fillText('I', width - 22, cy - 8);
    ctx.fillStyle = pal.title;
    ctx.fillText(`Constelación I/Q (${scheme}) · Ideal vs RX`, 12, 16, width - 24);
  }, [rxPoints, idealPoints, scheme, themeTick]);

  return (
    <canvas
      ref={canvasRef}
      className="h-56 w-full rounded-lg border border-[var(--border)] bg-[var(--canvas-bg)]"
    />
  );
}

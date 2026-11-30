'use client';

import { useRef, useState } from 'react';
import { playUiTick } from '@/audio/webAudioEngine';

interface TactileKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accentColor?: string;
  formatValue?: (val: number) => string;
  onChange: (val: number) => void;
}

/**
 * Perilla rotatoria táctil inspirada en hardware de audio (Teenage Engineering).
 * Soporta arrastre vertical, rueda del ratón y teclas de flecha para accesibilidad.
 */
export function TactileKnob({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  accentColor = '#38bdf8',
  formatValue,
  onChange,
}: TactileKnobProps) {
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef(0);
  const startValRef = useRef(value);

  const ratio = max > min ? Math.min(1, Math.max(0, (value - min) / (max - min))) : 0;
  const startAngle = -135;
  const endAngle = 135;
  const currentAngle = startAngle + ratio * (endAngle - startAngle);

  const clampAndStep = (raw: number) => {
    const stepped = Math.round((raw - min) / step) * step + min;
    const clamped = Math.min(max, Math.max(min, stepped));
    return Number(clamped.toFixed(6));
  };

  const emitChange = (next: number) => {
    const val = clampAndStep(next);
    if (val !== value) {
      playUiTick(700 + ratio * 500);
      onChange(val);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    startYRef.current = e.clientY;
    startValRef.current = value;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dy = startYRef.current - e.clientY;
    const span = max - min;
    const delta = (dy / 140) * span;
    emitChange(startValRef.current + delta);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      e.preventDefault();
      emitChange(value + step);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      e.preventDefault();
      emitChange(value - step);
    }
  };

  // Arco SVG de fondo y activo
  const r = 24;
  const cx = 32;
  const cy = 32;
  const polarToCartesian = (deg: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  };
  const arcPath = (a0: number, a1: number) => {
    const p0 = polarToCartesian(a0);
    const p1 = polarToCartesian(a1);
    const large = Math.abs(a1 - a0) > 180 ? 1 : 0;
    return `M ${p0.x} ${p0.y} A ${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`;
  };

  const displayText = formatValue ? formatValue(value) : `${value}${unit ? ` ${unit}` : ''}`;

  return (
    <div className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950/80 px-2.5 py-2.5 select-none">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={handleKeyDown}
        className={`relative h-16 w-16 cursor-ns-resize touch-none rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5500] ${
          dragging ? 'scale-[0.97]' : 'hover:scale-[1.03]'
        } transition-transform duration-150`}
      >
        <svg viewBox="0 0 64 64" className="h-full w-full">
          <path
            d={arcPath(startAngle, endAngle)}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          {ratio > 0.005 && (
            <path
              d={arcPath(startAngle, currentAngle)}
              fill="none"
              stroke={accentColor}
              strokeWidth="3.5"
              strokeLinecap="round"
            />
          )}
          <circle
            cx={cx}
            cy={cy}
            r="17"
            fill="#18181b"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="1.2"
          />
          <g transform={`rotate(${currentAngle} ${cx} ${cy})`}>
            <line
              x1={cx}
              y1={cy - 5}
              x2={cx}
              y2={cy - 14}
              stroke={accentColor}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        </svg>
      </div>
      <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400">
        {label}
      </span>
      <span className="font-mono text-xs font-semibold tabular-nums text-zinc-100">
        {displayText}
      </span>
    </div>
  );
}

'use client';

import { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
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
 * Perilla rotatoria táctil con botones -/+ laterales y valor numérico completo a ancho total.
 */
export function TactileKnob({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  accentColor = 'var(--tx-color)',
  formatValue,
  onChange,
}: TactileKnobProps) {
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const startYRef = useRef(0);
  const startValRef = useRef(value);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(String(value));
    }
  }, [value, editing]);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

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
      playUiTick(700 + ratio * 450);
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

  const commitDraft = () => {
    const parsed = Number(draft);
    if (!Number.isNaN(parsed)) {
      emitChange(parsed);
    }
    setEditing(false);
  };

  const r = 23;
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
    <div className="flex flex-col items-center gap-1 rounded-lg bg-[var(--surface-elevated)] p-2.5 select-none">
      <span className="text-center text-xs font-medium text-[var(--text-secondary)]">
        {label}
      </span>

      {/* Botones - / + flanqueando la perilla para dejar ancho completo al valor */}
      <div className="flex w-full items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => emitChange(value - step)}
          disabled={value <= min}
          aria-label={`Disminuir ${label}`}
          className="inline-flex min-h-[44px] min-w-[34px] items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--text-primary)] disabled:opacity-40"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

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
          className={`relative h-12 w-12 shrink-0 cursor-ns-resize touch-none rounded-full transition-transform duration-150 ${
            dragging ? 'scale-[0.97]' : 'hover:scale-[1.03]'
          }`}
        >
          <svg viewBox="0 0 64 64" className="h-full w-full" aria-hidden="true">
            <path
              d={arcPath(startAngle, endAngle)}
              fill="none"
              stroke="var(--border-strong)"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {ratio > 0.005 && (
              <path
                d={arcPath(startAngle, currentAngle)}
                fill="none"
                stroke={accentColor}
                strokeWidth="4"
                strokeLinecap="round"
              />
            )}
            <circle
              cx={cx}
              cy={cy}
              r="16"
              fill="var(--surface)"
              stroke="var(--border-strong)"
              strokeWidth="1.2"
            />
            <g transform={`rotate(${currentAngle} ${cx} ${cy})`}>
              <line
                x1={cx}
                y1={cy - 4}
                x2={cx}
                y2={cy - 13}
                stroke={accentColor}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          </svg>
        </div>

        <button
          type="button"
          onClick={() => emitChange(value + step)}
          disabled={value >= max}
          aria-label={`Aumentar ${label}`}
          className="inline-flex min-h-[44px] min-w-[34px] items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface)] hover:text-[var(--text-primary)] disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Lectura numérica a ancho completo sin truncamiento */}
      {editing ? (
        <input
          ref={inputRef}
          type="number"
          min={min}
          max={max}
          step={step}
          aria-label={`Valor exacto para ${label}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitDraft}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitDraft();
            else if (e.key === 'Escape') {
              setDraft(String(value));
              setEditing(false);
            }
          }}
          className="min-h-[44px] w-full rounded-md border border-[var(--accent)] bg-[var(--surface)] px-2 text-center font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]"
        />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(true)}
          title="Clic para ingresar valor numérico"
          className="min-h-[44px] w-full whitespace-nowrap rounded-md px-2 text-center font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)] transition-colors hover:bg-[var(--surface)]"
        >
          {displayText}
        </button>
      )}
    </div>
  );
}

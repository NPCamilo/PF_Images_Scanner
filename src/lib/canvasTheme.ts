'use client';

import { useEffect, useState } from 'react';

export interface CanvasPalette {
  bg: string;
  grid: string;
  axis: string;
  text: string;
  title: string;
  curveA: string;
  curveB: string;
  curveC: string;
  curveD: string;
  alias: string;
  monoFont: string;
}

export function readCanvasPalette(): CanvasPalette {
  const s = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--canvas-bg', '#0c0c0f'),
    grid: v('--canvas-grid', 'rgba(255,255,255,0.07)'),
    axis: v('--canvas-axis', 'rgba(255,255,255,0.22)'),
    text: v('--canvas-text', '#a1a1aa'),
    title: v('--canvas-title', '#f4f4f5'),
    curveA: v('--canvas-curve-a', '#38bdf8'),
    curveB: v('--canvas-curve-b', '#f59e0b'),
    curveC: v('--canvas-curve-c', '#34d399'),
    curveD: v('--canvas-curve-d', '#a78bfa'),
    alias: v('--canvas-alias', '#fb7185'),
    monoFont: v('--font-mono', 'IBM Plex Mono, monospace'),
  };
}

/**
 * Notifica a los canvas 2D para redibujarse al instante cuando cambia
 * el tema claro/oscuro o el tamaño de pantalla.
 */
export function useCanvasThemeTick(): number {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    const rootObserver = new MutationObserver(bump);
    rootObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    const mql = window.matchMedia?.('(prefers-color-scheme: dark)');
    mql?.addEventListener('change', bump);
    window.addEventListener('resize', bump);

    return () => {
      rootObserver.disconnect();
      mql?.removeEventListener('change', bump);
      window.removeEventListener('resize', bump);
    };
  }, []);

  return tick;
}

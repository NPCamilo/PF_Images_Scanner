'use client';

import { ArrowUpRight, ChevronDown, ChevronUp, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import type { PyodideStatus } from '@/lib/pyodideClient';

export type StudioTabId = 'cross' | 'audio' | 'image' | 'bitstream' | 'analog';

interface HeroStageProps {
  pyStatus: PyodideStatus;
  sfxEnabled: boolean;
  onToggleSfx: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onTriggerPreset: (presetId: 'photo-qpsk' | 'nyquist-alias' | 'awgn-storm') => void;
  activeTab: StudioTabId;
  onSelectTab: (tab: StudioTabId) => void;
}

const TABS: Array<{ id: StudioTabId; label: string }> = [
  { id: 'cross', label: 'Escáner Cruzado' },
  { id: 'audio', label: 'Audio & DAC' },
  { id: 'image', label: 'Imagen & Códecs' },
  { id: 'bitstream', label: 'Bits & Constelación' },
  { id: 'analog', label: 'Radio AM / FM' },
];

export function HeroStage({
  pyStatus,
  sfxEnabled,
  onToggleSfx,
  collapsed,
  onToggleCollapse,
  onTriggerPreset,
  activeTab,
  onSelectTab,
}: HeroStageProps) {
  const isReady = pyStatus.status === 'ready';

  return (
    <div className="space-y-6">
      {/* Barra Flotante Tipo Dynamic Island */}
      <header className="sticky top-4 z-30 mx-auto flex flex-wrap items-center justify-between gap-3 rounded-full border border-white/10 bg-zinc-900/80 px-4 py-2.5 shadow-[0_20px_50px_rgba(0,0,0,0.65)] backdrop-blur-2xl">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#ff5500] to-amber-500 text-xs font-bold text-white shadow-[0_0_16px_rgba(255,85,0,0.5)]">
            IS
          </div>
          <div className="leading-tight">
            <span className="text-sm font-semibold tracking-tight text-white">
              Project Image Scanner
            </span>
            <div className="flex items-center gap-1.5 font-mono text-[10px]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isReady ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span className={isReady ? 'text-emerald-300' : 'text-amber-300'}>
                {isReady ? 'PYTHON WASM · LISTO' : pyStatus.message}
              </span>
            </div>
          </div>
        </div>

        {/* Selector de Modos */}
        <nav aria-label="Estaciones del estudio" className="flex flex-wrap items-center gap-1">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectTab(t.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-200 active:scale-[0.98] ${
                activeTab === t.id
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSfx}
            title={sfxEnabled ? 'Silenciar micro-feedback táctil' : 'Activar micro-feedback táctil'}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/10 bg-zinc-950/70 text-zinc-300 transition hover:border-white/25 hover:text-white"
          >
            {sfxEnabled ? <Volume2 className="h-3.5 w-3.5 text-cyan-400" /> : <VolumeX className="h-3.5 w-3.5 text-zinc-500" />}
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-zinc-950/70 px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-zinc-300 transition hover:border-white/25"
          >
            {collapsed ? (
              <>
                Portada <ChevronDown className="h-3 w-3" />
              </>
            ) : (
              <>
                Estudio <ChevronUp className="h-3 w-3" />
              </>
            )}
          </button>
        </div>
      </header>

      {/* Bento Hero Asimétrico con Ultramock 3D */}
      {!collapsed && (
        <section className="animate-reveal grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          {/* Bloque Editorial + Presets 1-Clic */}
          <div className="double-bezel-shell lg:col-span-7">
            <div className="double-bezel-core flex h-full flex-col justify-between p-6 sm:p-8">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-300">
                  <Zap className="h-3 w-3 text-[#ff5500]" /> Estudio Abierto · 0ms Latencia Local
                </span>
                <h1 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                  Convierte imágenes, voz y bits en{' '}
                  <span className="text-[#ff6b2b]">señales vivas</span>.
                </h1>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-zinc-400">
                  Escanea, comprime con Huffman o DCT, modula sobre ondas audibles, inyecta ruido real y reconstruye al instante directo en tu navegador.
                </p>
              </div>

              <div className="mt-6 space-y-2.5">
                <p className="font-mono text-[10px] uppercase tracking-widest text-zinc-500">
                  Pruébalo en 1 clic
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onTriggerPreset('photo-qpsk')}
                    className="group inline-flex items-center gap-2 rounded-full bg-[#ff5500] py-2 pl-4 pr-2 text-xs font-semibold text-white shadow-[0_0_24px_-4px_rgba(255,85,0,0.55)] transition hover:-translate-y-0.5 active:scale-[0.98]"
                  >
                    <span>Foto → Sonido (QPSK)</span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-black/20 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onTriggerPreset('nyquist-alias')}
                    className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-zinc-950/90 py-2 pl-4 pr-2 text-xs font-medium text-zinc-100 transition hover:-translate-y-0.5 hover:border-cyan-400/50 active:scale-[0.98]"
                  >
                    <span>Romper Nyquist (Aliasing)</span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                      <ArrowUpRight className="h-3.5 w-3.5 text-cyan-300" />
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onTriggerPreset('awgn-storm')}
                    className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-zinc-950/90 py-2 pl-4 pr-2 text-xs font-medium text-zinc-100 transition hover:-translate-y-0.5 hover:border-amber-400/50 active:scale-[0.98]"
                  >
                    <span>Tormenta AWGN (-6 dB)</span>
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                      <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Ultramock 3D Hardware Viewport */}
          <div className="[perspective:1200px] lg:col-span-5">
            <div className="relative transform-gpu transition-transform duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] [transform-style:preserve-3d] lg:[transform:rotateX(6deg)_rotateY(-5deg)] lg:hover:[transform:rotateX(1deg)_rotateY(0deg)]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -inset-2 rounded-3xl bg-gradient-to-tr from-cyan-500/20 via-transparent to-[#ff5500]/20 blur-2xl"
              />
              <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-zinc-950 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.85)]">
                <div className="flex items-center justify-between border-b border-white/10 bg-zinc-900/70 px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
                  </div>
                  <span className="font-mono text-[10px] text-zinc-400">
                    signal-prism · client-wasm
                  </span>
                  <span className="h-2 w-2 rounded-full bg-cyan-400" />
                </div>
                <div className="relative aspect-video overflow-hidden bg-black">
                  <img
                    src="/assets/hero-signal-prism.jpg"
                    alt="Módulo prisma digital que transforma matriz de píxeles en ondas acústicas y pulsos binarios"
                    className="h-full w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.03] to-white/[0.12]" />
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

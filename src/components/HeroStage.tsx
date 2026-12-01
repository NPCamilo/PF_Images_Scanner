'use client';

import { ArrowUpRight, ChevronDown, ChevronUp, Volume2, VolumeX } from 'lucide-react';
import { ToolDrawer } from '@/components/ui/ToolDrawer';
import type { PyodideStatus } from '@/lib/pyodideClient';
import { ThemeToggle } from '@/lib/theme';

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

const GUIDE_ITEMS: Array<{
  id: StudioTabId;
  name: string;
  purpose: string;
}> = [
  {
    id: 'cross',
    name: 'Escáner Cruzado',
    purpose: 'Convierte una imagen en bits, comprímela, transmítela como audio y reconstruye el resultado comparando original contra recibido.',
  },
  {
    id: 'audio',
    name: 'Audio & DAC',
    purpose: 'Sube audio, graba tu voz o genera tonos para experimentar muestreo Nyquist, aliasing, cuantización PCM y reconstrucción DAC.',
  },
  {
    id: 'image',
    name: 'Imagen & Códecs',
    purpose: 'Comprime fotos o patrones con DCT (JPEG), Huffman o RLE, inspecciona el filtro de rojo dominante y exporta a .DSPBIN o .SVG.',
  },
  {
    id: 'bitstream',
    name: 'Bits & Constelación',
    purpose: 'Escribe texto o hexadecimal para ver su forma de onda NRZ/Manchester, diagrama de ojo y dispersión I/Q bajo ruido.',
  },
  {
    id: 'analog',
    name: 'Radio AM / FM',
    purpose: 'Modula una señal analógica sobre portadora continua AM o FM Carson, añade ruido y escucha el mensaje recuperado.',
  },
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
  const isError = pyStatus.status === 'error';

  return (
    <div className="space-y-6">
      {/* Encabezado Sticky único y ligero */}
      <header className="sticky top-0 z-30 -mx-4 border-b border-[var(--border)] bg-[var(--bg-canvas)]/92 px-4 py-2.5 backdrop-blur-md sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 lg:flex-nowrap lg:gap-3">
          <div className="order-1 flex min-w-0 shrink-0 items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#ff6b1a] font-display text-sm font-bold text-[#09090b]"
            >
              IS
            </div>
            <div className="min-w-0 leading-tight">
              <span className="block truncate font-display text-sm font-semibold text-[var(--text-primary)] xl:text-base">
                Project Image Scanner
              </span>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isReady
                      ? 'bg-[var(--ok-color)]'
                      : isError
                        ? 'bg-[var(--err-color)]'
                        : 'bg-[var(--rx-color)]'
                  }`}
                />
                <span
                  className={
                    isReady
                      ? 'text-[var(--ok-color)]'
                      : isError
                        ? 'text-[var(--err-color)]'
                        : 'text-[var(--rx-color)]'
                  }
                >
                  {isReady ? 'LISTO' : pyStatus.message}
                </span>
              </div>
            </div>
          </div>

          <div className="order-2 flex shrink-0 items-center gap-1 lg:order-3">
            <button
              type="button"
              onClick={onToggleSfx}
              aria-label={sfxEnabled ? 'Silenciar sonido táctil' : 'Activar sonido táctil'}
              aria-pressed={sfxEnabled}
              title={sfxEnabled ? 'Silenciar clic táctil' : 'Activar clic táctil'}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
            >
              {sfxEnabled ? (
                <Volume2 className="h-4 w-4 text-[var(--tx-color)]" />
              ) : (
                <VolumeX className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-3 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
            >
              {collapsed ? (
                <>
                  Guía <ChevronDown className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Ocultar guía <ChevronUp className="h-3.5 w-3.5" />
                </>
              )}
            </button>
            <ThemeToggle />
          </div>

          <nav
            aria-label="Estaciones del estudio"
            className="no-scrollbar order-3 flex w-full items-center gap-1 overflow-x-auto pb-0.5 lg:order-2 lg:w-auto lg:justify-center lg:overflow-visible lg:pb-0"
          >
            {TABS.map((t) => {
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTab(t.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors xl:px-3.5 xl:text-sm ${
                    isActive
                      ? 'bg-[var(--text-primary)] font-semibold text-[var(--surface)]'
                      : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Introducción abierta sin tarjetas pesadas */}
      {!collapsed && (
        <section
          aria-label="Introducción y guía rápida"
          className="border-b border-[var(--border)] pb-6"
        >
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              <div>
                <h1 className="font-display text-2xl font-bold leading-[1.15] text-[var(--text-primary)] sm:text-3xl">
                  Transforma imágenes, voz y texto en señales que puedes ver y escuchar.
                </h1>
                <p className="mt-2.5 max-w-[64ch] text-sm leading-relaxed text-[var(--text-secondary)]">
                  Este estudio gratuito funciona directo en tu navegador: eliges una fuente, la comprimes o transmites por ondas audibles, y comparas al instante qué tan fiel regresa al otro extremo.
                </p>
              </div>

              {/* Guía de uso en 3 pasos claros */}
              <div className="grid grid-cols-1 gap-4 border-t border-[var(--border)] pt-4 text-xs sm:grid-cols-3">
                <div>
                  <span className="font-mono font-semibold text-[var(--accent-text)]">01 · Elige</span>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    Sube una foto, graba tu voz o arranca con uno de los ejemplos listos abajo.
                  </p>
                </div>
                <div>
                  <span className="font-mono font-semibold text-[var(--tx-color)]">02 · Ajusta</span>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    Abre solo los desplegables que necesites: códec, ruido del canal o velocidad.
                  </p>
                </div>
                <div>
                  <span className="font-mono font-semibold text-[var(--ok-color)]">03 · Compara</span>
                  <p className="mt-1 text-[var(--text-secondary)]">
                    Desliza el visor, escucha la onda resultante y descarga en WAV, PNG o SVG.
                  </p>
                </div>
              </div>

              {/* Acciones rápidas en lenguaje claro */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onTriggerPreset('photo-qpsk')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#ff6b1a] px-4 text-sm font-semibold text-[#09090b] transition-colors hover:bg-[#ff5500] active:scale-[0.98]"
                >
                  <span>Probar imagen a sonido</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onTriggerPreset('nyquist-alias')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-strong)] px-3.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)] active:scale-[0.98]"
                >
                  <span>Escuchar efecto Nyquist</span>
                  <ArrowUpRight className="h-4 w-4 text-[var(--tx-color)]" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onTriggerPreset('awgn-storm')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-strong)] px-3.5 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--rx-color)] active:scale-[0.98]"
                >
                  <span>Simular ruido fuerte</span>
                  <ArrowUpRight className="h-4 w-4 text-[var(--rx-color)]" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Imagen editorial limpia integrada sin cromo ni cajas extra */}
            <div className="lg:col-span-4">
              <div className="relative h-44 overflow-hidden rounded-xl bg-[#09090b] sm:h-52 lg:h-[220px]">
                <img
                  src="/assets/hero-signal-prism.jpg"
                  alt="Prisma de señales que convierte una imagen en ondas acústicas y pulsos binarios"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Desplegable con el mapa de las 5 herramientas */}
          <div className="mt-5">
            <ToolDrawer
              title="Explorar qué hace cada una de las 5 herramientas"
              hint="5 estaciones interactivas"
            >
              <div className="divide-y divide-[var(--border)]">
                {GUIDE_ITEMS.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between gap-2 py-2.5 sm:flex-row sm:items-center"
                  >
                    <div className="max-w-[68ch]">
                      <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        {item.name}
                      </span>
                      <p className="text-xs text-[var(--text-secondary)]">{item.purpose}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectTab(item.id)}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 self-start rounded-lg border border-[var(--border)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)] sm:self-center"
                    >
                      <span>Abrir</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </ToolDrawer>
          </div>
        </section>
      )}
    </div>
  );
}

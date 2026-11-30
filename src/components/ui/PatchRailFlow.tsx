'use client';

export type PipelineNodeId =
  | 'intake'
  | 'compress'
  | 'modulate'
  | 'channel'
  | 'demodulate'
  | 'audit';

interface PatchRailFlowProps {
  activeNode: PipelineNodeId;
  onSelectNode: (node: PipelineNodeId) => void;
  summaryBadges?: Partial<Record<PipelineNodeId, string>>;
}

const NODES: Array<{ id: PipelineNodeId; title: string; tag: string }> = [
  { id: 'intake', title: '1. Admisión', tag: '2D / x[n]' },
  { id: 'compress', title: '2. Compresión', tag: 'RLE / Huff / DCT' },
  { id: 'modulate', title: '3. Portadora CW', tag: 'ASK / FSK / PSK' },
  { id: 'channel', title: '4. Canal AWGN', tag: 'Ruido & BW' },
  { id: 'demodulate', title: '5. Demodulación', tag: 'I/Q & Sinc' },
  { id: 'audit', title: '6. Auditoría', tag: 'BER · PSNR · ρ' },
];

/**
 * Patch Rail interactivo con pulsos animados de señal.
 * Permite revelación progresiva por etapa sin saturar la pantalla.
 */
export function PatchRailFlow({
  activeNode,
  onSelectNode,
  summaryBadges,
}: PatchRailFlowProps) {
  return (
    <div className="relative overflow-x-auto rounded-2xl border border-white/10 bg-zinc-950/80 p-3">
      <div className="relative flex min-w-[680px] items-center justify-between gap-2">
        {/* Línea conectora animada SVG */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute left-8 right-8 top-1/2 h-2 -translate-y-1/2"
          preserveAspectRatio="none"
        >
          <line
            x1="0%"
            y1="50%"
            x2="100%"
            y2="50%"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="2"
          />
          <line
            x1="0%"
            y1="50%"
            x2="100%"
            y2="50%"
            stroke="#38bdf8"
            strokeWidth="2"
            className="animate-signal-flow"
          />
        </svg>

        {NODES.map((node) => {
          const isActive = activeNode === node.id;
          const badge = summaryBadges?.[node.id];
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node.id)}
              className={`relative z-10 flex flex-1 flex-col items-start rounded-xl border px-3 py-2 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] ${
                isActive
                  ? 'border-[#ff5500]/60 bg-zinc-900 shadow-[0_0_24px_-6px_rgba(255,85,0,0.4)]'
                  : 'border-white/10 bg-zinc-950/95 hover:border-white/25'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-white">{node.title}</span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    isActive ? 'bg-[#ff5500] shadow-[0_0_8px_#ff5500]' : 'bg-zinc-700'
                  }`}
                />
              </div>
              <span className="mt-0.5 font-mono text-[10px] text-zinc-400">
                {badge ?? node.tag}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

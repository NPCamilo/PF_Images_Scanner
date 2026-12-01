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

const NODES: Array<{
  id: PipelineNodeId;
  title: string;
  tag: string;
  description: string;
}> = [
  {
    id: 'intake',
    title: '1. Admisión',
    tag: '2D / x[n]',
    description: 'Cuantiza los píxeles RGB en un flujo binario PCM antes de entrar al códec.',
  },
  {
    id: 'compress',
    title: '2. Compresión',
    tag: 'RLE / Huff / DCT',
    description: 'Reduce redundancia estadística y empaqueta la carga útil en binario .DSPBIN con CRC32.',
  },
  {
    id: 'modulate',
    title: '3. Portadora CW',
    tag: 'ASK / FSK / PSK',
    description: 'Mapea los bits sobre una onda acústica audible modulada en amplitud, frecuencia o fase.',
  },
  {
    id: 'channel',
    title: '4. Canal AWGN',
    tag: 'Ruido & BW',
    description: 'Simula ruido gaussiano calibrado (SNR dB) mostrando constelación I/Q y diagrama de ojo.',
  },
  {
    id: 'demodulate',
    title: '5. Demodulación',
    tag: 'I/Q & Sinc',
    description: 'Recupera símbolos I/Q coherentes y detecta errores binarios producidos por el canal.',
  },
  {
    id: 'audit',
    title: '6. Auditoría',
    tag: 'BER · PSNR · ρ',
    description: 'Calcula BER, MSE, PSNR y correlación de Pearson comparando TX contra la imagen recuperada.',
  },
];

/**
 * Selector limpio por etapas sin caja exterior pesada.
 */
export function PatchRailFlow({
  activeNode,
  onSelectNode,
  summaryBadges,
}: PatchRailFlowProps) {
  const activeMeta = NODES.find((n) => n.id === activeNode) ?? NODES[0];

  return (
    <div className="space-y-2.5 border-b border-[var(--border)] pb-4">
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
        {NODES.map((node) => {
          const isActive = activeNode === node.id;
          const badge = summaryBadges?.[node.id];
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectNode(node.id)}
              aria-pressed={isActive}
              className={`flex min-h-[44px] flex-col items-start justify-between rounded-lg px-2.5 py-2 text-left transition-colors active:scale-[0.98] ${
                isActive
                  ? 'bg-[var(--accent-tint)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1.5">
                <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                  {node.title}
                </span>
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    isActive ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
                  }`}
                />
              </div>
              <span className="mt-0.5 font-mono text-xs text-[var(--text-secondary)]">
                {badge ?? node.tag}
              </span>
            </button>
          );
        })}
      </div>

      {activeMeta && (
        <p className="text-xs text-[var(--text-secondary)]">
          <strong className="font-semibold text-[var(--text-primary)]">{activeMeta.title}:</strong>{' '}
          {activeMeta.description}
        </p>
      )}
    </div>
  );
}

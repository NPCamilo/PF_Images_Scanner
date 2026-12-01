'use client';

interface ToolDrawerProps {
  title: string;
  hint?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

/**
 * Desplegable nativo (<details>) para revelar controles y gráficas bajo demanda,
 * manteniendo la primera impresión limpia y sin sobrecarga de tarjetas.
 */
export function ToolDrawer({
  title,
  hint,
  defaultOpen = false,
  children,
}: ToolDrawerProps) {
  return (
    <details className="studio-drawer" open={defaultOpen}>
      <summary>
        <span>{title}</span>
        {hint && (
          <span className="ml-auto font-mono text-xs font-normal text-[var(--text-secondary)]">
            {hint}
          </span>
        )}
      </summary>
      <div className="space-y-3 pb-4 pt-1">{children}</div>
    </details>
  );
}

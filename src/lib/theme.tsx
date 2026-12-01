'use client';

import { useEffect, useState } from 'react';

export type ResolvedTheme = 'light' | 'dark';

function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applySchemeToDom(stored: ResolvedTheme | null) {
  const root = document.documentElement;
  const meta = document.querySelector('meta[name="color-scheme"]');
  const effective: ResolvedTheme = stored ?? (getSystemPrefersDark() ? 'dark' : 'light');

  if (meta) {
    meta.setAttribute('content', stored ?? 'light dark');
  }
  root.classList.toggle('dark', effective === 'dark');
  root.classList.toggle('light', effective === 'light');
  return effective;
}

/**
 * Control discreto de cambio de tema Claro / Oscuro para la esquina superior derecha.
 * Respeta prefers-color-scheme por defecto, persiste override manual en localStorage
 * y anima suavemente un ícono SVG vectorial entre onda solar (claro) y fase invertida lunar (oscuro).
 */
export function ThemeToggle() {
  const [resolved, setResolved] = useState<ResolvedTheme>('dark');

  useEffect(() => {
    const sync = () => {
      try {
        const raw = localStorage.getItem('color-scheme');
        const stored = raw === 'light' || raw === 'dark' ? raw : null;
        setResolved(applySchemeToDom(stored));
      } catch {
        setResolved(applySchemeToDom(null));
      }
    };

    sync();

    const mql = window.matchMedia?.('(prefers-color-scheme: dark)');
    const onMediaChange = () => {
      try {
        const raw = localStorage.getItem('color-scheme');
        if (raw !== 'light' && raw !== 'dark') {
          setResolved(applySchemeToDom(null));
        }
      } catch {
        setResolved(applySchemeToDom(null));
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'color-scheme') sync();
    };

    mql?.addEventListener('change', onMediaChange);
    window.addEventListener('storage', onStorage);
    return () => {
      mql?.removeEventListener('change', onMediaChange);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const handleToggle = () => {
    const target: ResolvedTheme = resolved === 'dark' ? 'light' : 'dark';
    const system: ResolvedTheme = getSystemPrefersDark() ? 'dark' : 'light';

    try {
      if (target === system) {
        localStorage.removeItem('color-scheme');
        setResolved(applySchemeToDom(null));
      } else {
        localStorage.setItem('color-scheme', target);
        setResolved(applySchemeToDom(target));
      }
    } catch {
      setResolved(applySchemeToDom(target));
    }
  };

  const isDark = resolved === 'dark';

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label="Cambiar entre modo claro y oscuro"
      aria-pressed={isDark}
      title={isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors duration-200 hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] active:scale-[0.97]"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="h-[19px] w-[19px] overflow-visible"
      >
        {/* Onda de referencia discreta de fase */}
        <path
          d="M2.5 18.5C5.2 15.5 7.8 21.5 10.5 18.5"
          className="origin-center transition-all duration-300"
          style={{
            opacity: isDark ? 0.5 : 0.65,
            transform: isDark ? 'scaleY(-1) translateY(-37px)' : 'scaleY(1)',
          }}
        />
        {/* Núcleo solar -> media luna con fase invertida */}
        <g
          className="origin-center transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ transform: isDark ? 'rotate(-24deg)' : 'rotate(0deg)' }}
        >
          {isDark ? (
            <path d="M18 12.6A6 6 0 0 1 10.4 5a6 6 0 1 0 7.6 7.6Z" />
          ) : (
            <>
              <circle cx="12" cy="10" r="4" />
              <path d="M12 2.5v1.8M12 15.7v1.8M4.5 10h1.8M17.7 10h1.8M6.7 4.7l1.3 1.3M16 14l1.3 1.3M17.3 4.7 16 6M8 14l-1.3 1.3" />
            </>
          )}
        </g>
      </svg>
    </button>
  );
}

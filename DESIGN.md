# Design System — Project Image Scanner

## 1. Visual World & Dual-Theme Architecture
- **Identity:** Precision DSP Laboratory Instrument (inspired by hardware audio/RF test equipment, clear technical paper sheets in light mode, and calibrated dark studio benches at night).
- **Dual Theme System (`:root` + `prefers-color-scheme` + `<meta name="color-scheme">` + `localStorage`):**
  - **Light Mode (Paper Bench):** Canvas `#f6f6f4`, Panel `#ffffff`, Sunken/Input `#f0f0ec`, Primary Text `#111113`, Secondary Text `#52525b` (`>= 7:1`), Hairline Border `rgba(9, 9, 11, 0.12)`.
  - **Dark Mode (Dark Bench):** Canvas `#09090b`, Panel `#111114`, Elevated/Input `#18181b`, Primary Text `#f4f4f5`, Secondary Text `#a1a1aa` (`>= 7:1`), Hairline Border `rgba(255, 255, 255, 0.10)`.
- **Flat Single-Level Cards:** No nested bordered boxes inside cards (`nested-cards` banned) and zero zero-offset neon glows (`dark-glow` banned). Structural hierarchy relies on padding, dividers, and typographic contrast.

## 2. Typography (Fixed Brief)
- **Display & Headings (`h1`–`h3`, station names):** `Plus Jakarta Sans` (`--font-jakarta`), weights 600–700, `tracking: -0.025em`, `text-wrap: balance`.
- **Body & UI Controls:** `Inter` (`--font-inter`), weights 400–600, `text-wrap: pretty`.
- **Telemetry, Frequencies, Bits & Canvas Axes:** `IBM Plex Mono` (`--font-ibm-mono`) with `font-variant-numeric: tabular-nums slashed-zero`.
- **Type Floor:** Minimum `12px` (`text-xs`) for metadata/labels/secondary buttons; `14px` (`text-sm`) for selects, inputs, body copy, and primary actions.

## 3. Semantic Color Tokens
- **Primary Hardware Accent:** `#ff6b1a` / `#ff5500` paired exclusively with dark foreground `#09090b` (`font-semibold`) for WCAG AA/AAA contrast (`> 6.5:1`).
- **TX Signal:** `#0284c7` (light) / `#38bdf8` (dark).
- **RX Signal:** `#b45309` text · `#d97706` stroke (light) / `#f59e0b` (dark).
- **Pass / Ready (`LISTO`):** `#047857` (light) / `#34d399` (dark).
- **Error / Alias / Critical SNR:** `#be123c` (light) / `#fb7185` (dark).

# Design System — Project Image Scanner

## 1. Visual World & Aesthetic Direction
- **Identity:** Hardware-inspired Open DSP Studio (combining Teenage Engineering physical instrument ergonomics, Apple Double-Bezel enclosures, and NVIDIA real-time telemetry).
- **Surface Hierarchy (3-Layer Atmospheric Base):**
  - Canvas base: `#09090b` (`bg-zinc-950`)
  - Ambient lighting: Radial cyan/orange gradient orbs (`blur-[130px]`) + subtle `26px` dot-grid with radial fade mask.
  - Anti-banding texture: Fixed `3%` opacity monochromatic SVG fractal noise overlay.
- **Double-Bezel Enclosures:** Outer shell (`p-[5px] rounded-3xl border-white/10`) + Inner core (`rounded-[calc(1.5rem-5px)] bg-[#0f0f12]/88` with top specular inset highlight).

## 2. Typography & Color Tokens
- **Display & UI:** `Plus Jakarta Sans` (`--font-jakarta`).
- **Telemetry & Metrics:** `JetBrains Mono` (`--font-jetbrains`) with `tabular-nums`.
- **Accents:**
  - Primary Hardware Action: International Orange `#ff5500` / `#ff6b2b`.
  - Signal Trace: Cyan `#38bdf8`.
  - Valid / Pass: Emerald `#10b981`.
  - Alert / Aliasing / Error: Rose `#f43f5e`.

## 3. Custom Interactive Components
- `HeroStage`: Floating Dynamic Island navigation + 1-click live demo presets + Ultramock 3D perspective showcase (`hero-signal-prism.jpg`).
- `TactileKnob`: Accessible SVG rotary encoder (`role="slider"`, drag, keyboard arrows, optional 18ms Web Audio click feedback).
- `ImageSplitCompare`: NVIDIA-style draggable split comparison viewport with Atkinson 1-bit dithering preview toggle (`Ditther`).
- `PatchRailFlow`: Animated SVG signal-path stage selector for progressive disclosure.

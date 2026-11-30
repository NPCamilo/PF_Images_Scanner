# Product — Project Image Scanner

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Público general, creadores digitales, estudiantes de ingeniería y entusiastas del audio/imagen que buscan transformar, comprimir, visualizar y transmitir señales entre imagen, sonido y bits directamente desde el navegador sin instalar software ni registrarse.

## Product Purpose

**Project Image Scanner** es un estudio web interactivo, gratuito y de latencia cero para convertir imágenes en ondas acústicas moduladas y reconstruirlas, comprimir audio e imágenes con códecs clásicos y modernos (RLE, Huffman, $\mu$-law, DCT $8\times 8$), estudiar espectros FFT/STFT y simular canales ruidosos AWGN con análisis en tiempo real.

## Positioning

Todo el cómputo científico corre **100% en el navegador del usuario** mediante **Python + NumPy sobre Pyodide WebAssembly** dentro de un Web Worker, combinado con renderizado Canvas 2D a 60 FPS y Web Audio API nativa. No depende de servidores de procesamiento ni muestra muros teóricos al entrar: el usuario experimenta directamente mediante presets de 1 clic, controles táctiles y comparación visual inmediata.

## Capabilities & Constraints

- **Idioma:** 100% Español (terminología técnica precisa en Hz, dB, ms, BER, PSNR).
- **Modos:** Escáner Cruzado (`Imagen ↔ Bit ↔ Audio CW ↔ Canal ↔ Imagen`), Audio & DAC (`NQS`, `PCM`, `μ-law`, `Sinc/ZOH`, `STFT`), Imagen & Códecs (`RLE`, `Huffman`, `DCT 8×8`, `.dspbin`, `.svg`, filtro rojo), Traza de Bits & Constelación (`NRZ`, `Manchester`, `ASK`, `FSK`, `BPSK`, `QPSK`, Ojo, Constelación $I/Q$) y Radio Analógica (`AM-LC`, `AM-SC`, `FM Carson`).
- **Restricciones:** Cero dependencias pesadas en el cliente (sin Three.js ni librerías UI pesadas; motor Python sin SciPy).

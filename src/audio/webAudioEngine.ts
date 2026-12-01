/**
 * Motor Acústico del Navegador — Web Audio API
 * Permite reproducción instantánea con estado activo/detener, decodificación WAV/MP3 y grabación por micrófono.
 */

let sharedCtx: AudioContext | null = null;
let activeSource: AudioBufferSourceNode | null = null;
let activePlaybackKey: string | null = null;
let activeTimer: ReturnType<typeof setInterval> | null = null;
let activeFallbackStop: ReturnType<typeof setTimeout> | null = null;

type PlaybackListener = (state: { key: string | null; progress: number; error: string | null }) => void;
const listeners = new Set<PlaybackListener>();

function notifyPlayback(state: { key: string | null; progress: number; error: string | null }) {
  listeners.forEach((fn) => fn(state));
}

export function subscribeAudioPlayback(fn: PlaybackListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function getAudioContext(): AudioContext {
  if (typeof window === 'undefined') {
    throw new Error('Web Audio API solo está disponible en el navegador.');
  }
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new window.AudioContext();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume();
  }
  return sharedCtx;
}

let sfxEnabled = true;
let lastTickAt = 0;

export function setUiSfxEnabled(enabled: boolean): void {
  sfxEnabled = enabled;
}

/** Micro-clic táctil opcional al girar perillas o cambiar modos */
export function playUiTick(freqHz = 920): void {
  if (!sfxEnabled || typeof window === 'undefined') return;
  const nowMs = performance.now();
  if (nowMs - lastTickAt < 35) return;
  lastTickAt = nowMs;
  try {
    const ctx = getAudioContext();
    if (ctx.state !== 'running') return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freqHz, ctx.currentTime);
    gain.gain.setValueAtTime(0.025, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.018);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.02);
  } catch {
    // Ignorar si aún no hay gesto del usuario
  }
}

export function stopSignalAudio(): void {
  if (activeTimer) {
    clearInterval(activeTimer);
    activeTimer = null;
  }
  if (activeFallbackStop) {
    clearTimeout(activeFallbackStop);
    activeFallbackStop = null;
  }
  if (activeSource) {
    try {
      activeSource.onended = null;
      activeSource.stop();
      activeSource.disconnect();
    } catch {
      // Ya detenido
    }
    activeSource = null;
  }
  activePlaybackKey = null;
  notifyPlayback({ key: null, progress: 0, error: null });
}

export async function playSignalAudio(
  samples: number[],
  fs: number,
  playbackKey = 'default'
): Promise<void> {
  if (activePlaybackKey === playbackKey) {
    stopSignalAudio();
    return;
  }

  stopSignalAudio();

  if (samples.length === 0 || fs <= 0) {
    notifyPlayback({ key: null, progress: 0, error: 'No hay muestras válidas para reproducir.' });
    return;
  }

  const safeFs = Math.min(192000, Math.max(3000, fs));
  const durationMs = Math.max(250, (samples.length / safeFs) * 1000);
  const startedAt = performance.now();

  // Notificar de inmediato al estado UI antes de esperar al hardware de audio
  activePlaybackKey = playbackKey;
  notifyPlayback({ key: playbackKey, progress: 0.02, error: null });

  activeTimer = setInterval(() => {
    const elapsed = performance.now() - startedAt;
    const ratio = Math.min(0.99, elapsed / durationMs);
    if (activePlaybackKey === playbackKey) {
      notifyPlayback({ key: playbackKey, progress: ratio, error: null });
    }
  }, 50);

  activeFallbackStop = setTimeout(() => {
    if (activePlaybackKey === playbackKey) {
      stopSignalAudio();
    }
  }, durationMs + 80);

  try {
    const ctx = getAudioContext();
    if (ctx.state === 'suspended') {
      await Promise.race([
        ctx.resume(),
        new Promise<void>((resolve) => setTimeout(resolve, 120)),
      ]);
    }
    if (activePlaybackKey !== playbackKey) return;

    const buffer = ctx.createBuffer(1, samples.length, safeFs);
    const channel = buffer.getChannelData(0);

    let peak = 0;
    for (let i = 0; i < samples.length; i++) {
      peak = Math.max(peak, Math.abs(samples[i] ?? 0));
    }
    const scale = peak > 1.0 ? 0.95 / peak : 0.95;
    for (let i = 0; i < samples.length; i++) {
      channel[i] = (samples[i] ?? 0) * scale;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    activeSource = source;

    source.onended = () => {
      if (activeSource === source) {
        stopSignalAudio();
      }
    };

    source.start();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error al reproducir audio en Web Audio API.';
    stopSignalAudio();
    notifyPlayback({ key: null, progress: 0, error: msg });
    throw err;
  }
}

export async function decodeAudioFileToMono(file: File): Promise<{ samples: number[]; fs: number }> {
  const ctx = getAudioContext();
  const arrayBuffer = await file.arrayBuffer();
  const decoded = await ctx.decodeAudioData(arrayBuffer);
  const length = decoded.length;
  const channels = decoded.numberOfChannels;
  const mono = new Array<number>(length).fill(0);

  for (let ch = 0; ch < channels; ch++) {
    const chData = decoded.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      mono[i] = (mono[i] ?? 0) + (chData[i] ?? 0) / channels;
    }
  }

  return { samples: mono, fs: decoded.sampleRate };
}

export async function captureMicrophone(durationMs = 1500): Promise<{ samples: number[]; fs: number }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const ctx = getAudioContext();
  const source = ctx.createMediaStreamSource(stream);
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  const chunks: number[] = [];

  return new Promise((resolve) => {
    processor.onaudioprocess = (e) => {
      const input = e.inputBuffer.getChannelData(0);
      for (let i = 0; i < input.length; i++) {
        chunks.push(input[i] ?? 0);
      }
    };

    source.connect(processor);
    processor.connect(ctx.destination);

    setTimeout(() => {
      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      resolve({ samples: chunks, fs: ctx.sampleRate });
    }, durationMs);
  });
}

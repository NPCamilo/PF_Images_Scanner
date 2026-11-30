'use client';

import { useCallback, useEffect, useState } from 'react';
import { Play, Radio } from 'lucide-react';
import { playSignalAudio } from '@/audio/webAudioEngine';
import { OscilloscopeCanvas } from '@/components/canvas/OscilloscopeCanvas';
import { SpectrumCanvas } from '@/components/canvas/SpectrumCanvas';
import { TactileKnob } from '@/components/ui/TactileKnob';
import { pyodideDsp } from '@/lib/pyodideClient';

interface AnalogTransceiverResponse {
  scheme: 'AM-LC' | 'AM-SC' | 'FM';
  carrierHz: number;
  estimatedBandwidthHz: number;
  modulationIndex: number;
  fs: number;
  originalSignal: number[];
  modulatedWaveform: number[];
  modulatedAudio: number[];
  recoveredSignal: number[];
  basebandSpectrum: {
    frequencies: number[];
    magnitudesDb: number[];
    bandwidthHz: number;
  };
  carrierSpectrum: {
    frequencies: number[];
    magnitudesDb: number[];
    bandwidthHz: number;
    dominantFrequencyHz: number;
  };
  metrics: {
    mse: number;
    snrDb: number;
    pearsonCorrelation: number;
    channelSnrDb: number;
  };
}

export function AnalogRadioTab({
  pyodideReady,
  onError,
}: {
  pyodideReady: boolean;
  onError: (msg: string | null) => void;
}) {
  const [scheme, setScheme] = useState<'AM-LC' | 'AM-SC' | 'FM'>('FM');
  const [frequencyHz, setFrequencyHz] = useState(140);
  const [carrierHz, setCarrierHz] = useState(2400);
  const [modIndex, setModIndex] = useState(0.8);
  const [freqDevHz, setFreqDevHz] = useState(450);
  const [snrDb, setSnrDb] = useState(60);
  const [amMethod, setAmMethod] = useState<'hilbert' | 'rectifier'>('hilbert');
  const [data, setData] = useState<AnalogTransceiverResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const runAnalog = useCallback(async () => {
    if (!pyodideReady) return;
    setBusy(true);
    onError(null);
    try {
      const res = await pyodideDsp.call<AnalogTransceiverResponse>('runAnalogTransceiver', {
        scheme,
        waveform: 'sine',
        frequencyHz,
        carrierHz,
        modulationIndex: modIndex,
        freqDeviationHz: freqDevHz,
        snrDb,
        amMethod,
        fs: 16000,
        durationSec: 0.1,
      });
      setData(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [pyodideReady, scheme, frequencyHz, carrierHz, modIndex, freqDevHz, snrDb, amMethod, onError]);

  useEffect(() => {
    void runAnalog();
  }, [runAnalog]);

  return (
    <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
      <aside className="double-bezel-shell lg:col-span-4">
        <div className="double-bezel-core space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <Radio className="h-4 w-4 text-[#ff5500]" /> Transceptor Analógico CW
            </h2>
            <span className="rounded-full bg-white/5 px-2.5 py-0.5 font-mono text-[10px] text-zinc-400">
              BB ↔ ±fc
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-zinc-950 p-1">
            {(['FM', 'AM-LC', 'AM-SC'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScheme(s)}
                className={`rounded-lg py-2 font-mono text-xs font-medium transition ${
                  scheme === s
                    ? 'bg-[#ff5500] text-white shadow'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <TactileKnob
              label="Mensaje f₀"
              value={frequencyHz}
              min={40}
              max={400}
              step={10}
              unit="Hz"
              accentColor="#38bdf8"
              onChange={setFrequencyHz}
            />
            <TactileKnob
              label="Portadora fc"
              value={carrierHz}
              min={1200}
              max={4500}
              step={100}
              unit="Hz"
              accentColor="#ff5500"
              onChange={setCarrierHz}
            />
            {scheme === 'FM' ? (
              <TactileKnob
                label="Desv. Δf"
                value={freqDevHz}
                min={100}
                max={1200}
                step={50}
                unit="Hz"
                accentColor="#a78bfa"
                onChange={setFreqDevHz}
              />
            ) : (
              <TactileKnob
                label="Índice m"
                value={modIndex}
                min={0.1}
                max={1.2}
                step={0.05}
                accentColor="#a78bfa"
                formatValue={(v) => v.toFixed(2)}
                onChange={setModIndex}
              />
            )}
            <TactileKnob
              label="Canal SNR"
              value={snrDb}
              min={0}
              max={60}
              step={2}
              accentColor="#10b981"
              formatValue={(v) => (v >= 60 ? '∞ dB' : `${v} dB`)}
              onChange={setSnrDb}
            />
          </div>

          {scheme === 'AM-LC' && (
            <div>
              <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                Detector de Envolvente AM
              </label>
              <select
                value={amMethod}
                onChange={(e) => setAmMethod(e.target.value as 'hilbert' | 'rectifier')}
                className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-xs"
              >
                <option value="hilbert">Transformada de Hilbert</option>
                <option value="rectifier">Rectificador + Butterworth LPF</option>
              </select>
            </div>
          )}

          {data && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => void playSignalAudio(data.modulatedAudio, data.fs)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#ff5500]/20 px-3 py-2.5 text-xs font-medium text-[#ff9466] transition hover:bg-[#ff5500]/30 active:scale-[0.98]"
              >
                <Play className="h-3.5 w-3.5" /> Portadora CW
              </button>
              <button
                type="button"
                onClick={() => void playSignalAudio(data.recoveredSignal, data.fs)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/20 px-3 py-2.5 text-xs font-medium text-emerald-200 transition hover:bg-emerald-500/30 active:scale-[0.98]"
              >
                <Play className="h-3.5 w-3.5" /> Recuperada
              </button>
            </div>
          )}
        </div>
      </aside>

      <section className="space-y-4 lg:col-span-8">
        {data ? (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                <p className="font-mono text-[10px] uppercase text-zinc-400">
                  {scheme === 'FM' ? 'BW Carson' : 'Ancho de Banda'}
                </p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#ff884d]">
                  {data.estimatedBandwidthHz.toFixed(0)} Hz
                </p>
                <p className="font-mono text-[10px] text-zinc-500">
                  {scheme === 'FM' ? `β = ${data.modulationIndex.toFixed(2)}` : `fc = ${data.carrierHz} Hz`}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                <p className="font-mono text-[10px] uppercase text-zinc-400">Correlación ρ</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-emerald-400">
                  {data.metrics.pearsonCorrelation.toFixed(4)}
                </p>
                <p className="font-mono text-[10px] text-zinc-500">Fidelidad RX</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                <p className="font-mono text-[10px] uppercase text-zinc-400">SNR Recuperada</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-cyan-300">
                  {data.metrics.snrDb.toFixed(1)} dB
                </p>
                <p className="font-mono text-[10px] text-zinc-500">MSE = {data.metrics.mse.toFixed(4)}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                <p className="font-mono text-[10px] uppercase text-zinc-400">Traslación Espectral</p>
                <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-violet-300">
                  {data.carrierSpectrum.dominantFrequencyHz.toFixed(0)} Hz
                </p>
                <p className="font-mono text-[10px] text-zinc-500">BB → Pasabanda</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <OscilloscopeCanvas
                samples={data.modulatedWaveform}
                fs={data.fs}
                title={`Onda Modulada ${data.scheme} s(t)`}
              />
              <OscilloscopeCanvas
                samples={data.originalSignal}
                quantized={data.recoveredSignal}
                fs={data.fs}
                title="Mensaje Original (Cian) vs Recuperado RX (Ámbar)"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SpectrumCanvas
                frequencies={data.basebandSpectrum.frequencies}
                magnitudesDb={data.basebandSpectrum.magnitudesDb}
                bandwidthHz={data.basebandSpectrum.bandwidthHz}
              />
              <SpectrumCanvas
                frequencies={data.carrierSpectrum.frequencies}
                magnitudesDb={data.carrierSpectrum.magnitudesDb}
                bandwidthHz={data.carrierSpectrum.bandwidthHz}
              />
            </div>
          </>
        ) : (
          <div className="flex h-64 items-center justify-center rounded-2xl border border-white/10 bg-zinc-900/50 text-xs text-zinc-400">
            {busy ? 'Modulando onda continua CW en Python...' : 'Preparando transceptor...'}
          </div>
        )}
      </section>
    </div>
  );
}

'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { Play, Square } from 'lucide-react';
import { useAudioPlayback } from '@/audio/useAudioPlayback';
import { OscilloscopeCanvas } from '@/components/canvas/OscilloscopeCanvas';
import { SpectrumCanvas } from '@/components/canvas/SpectrumCanvas';
import { TactileKnob } from '@/components/ui/TactileKnob';
import { ToolDrawer } from '@/components/ui/ToolDrawer';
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
  const amMethodId = useId();
  const [scheme, setScheme] = useState<'AM-LC' | 'AM-SC' | 'FM'>('FM');
  const [frequencyHz, setFrequencyHz] = useState(140);
  const [carrierHz, setCarrierHz] = useState(2400);
  const [modIndex, setModIndex] = useState(0.8);
  const [freqDevHz, setFreqDevHz] = useState(450);
  const [snrDb, setSnrDb] = useState(60);
  const [amMethod, setAmMethod] = useState<'hilbert' | 'rectifier'>('hilbert');
  const [data, setData] = useState<AnalogTransceiverResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const { playingKey, togglePlay } = useAudioPlayback(onError);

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
        durationSec: 0.6,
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

  const isPlayingCarrier = playingKey === 'analog-cw';
  const isPlayingRecovered = playingKey === 'analog-rx';

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
      <aside className="space-y-4 lg:col-span-4 lg:border-r lg:border-[var(--border)] lg:pr-7">
        <div>
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Radio AM / FM
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Modula mensajes analógicos en portadora continua y escucha cómo se recuperan.
          </p>
        </div>

        <div
          role="group"
          aria-label="Esquema de modulación analógica"
          className="grid grid-cols-3 gap-1.5 rounded-lg bg-[var(--surface-elevated)] p-1"
        >
          {(['FM', 'AM-LC', 'AM-SC'] as const).map((s) => {
            const active = scheme === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => setScheme(s)}
                aria-pressed={active}
                className={`min-h-[44px] rounded-md font-mono text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#ff6b1a] text-[#09090b]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {s}
              </button>
            );
          })}
        </div>

        {data && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void togglePlay(data.modulatedAudio, data.fs, 'analog-cw')}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#ff6b1a] px-3 text-sm font-semibold text-[#09090b] transition-colors hover:bg-[#ff5500] active:scale-[0.98]"
            >
              {isPlayingCarrier ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" /> Detener CW
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" /> Portadora CW
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void togglePlay(data.recoveredSignal, data.fs, 'analog-rx')}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)] active:scale-[0.98]"
            >
              {isPlayingRecovered ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-current" /> Detener RX
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 text-[var(--tx-color)]" /> Recuperada
                </>
              )}
            </button>
          </div>
        )}

        <ToolDrawer
          title="Sintonización y parámetros RF"
          hint={`${frequencyHz} Hz → ${carrierHz} Hz`}
        >
          <div className="grid grid-cols-2 gap-2.5">
            <TactileKnob
              label="Mensaje f₀"
              value={frequencyHz}
              min={40}
              max={400}
              step={10}
              unit="Hz"
              accentColor="var(--tx-color)"
              onChange={setFrequencyHz}
            />
            <TactileKnob
              label="Portadora fc"
              value={carrierHz}
              min={1200}
              max={4500}
              step={100}
              unit="Hz"
              accentColor="var(--accent)"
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
                accentColor="var(--tx-color)"
                onChange={setFreqDevHz}
              />
            ) : (
              <TactileKnob
                label="Índice m"
                value={modIndex}
                min={0.1}
                max={1.2}
                step={0.05}
                accentColor="var(--tx-color)"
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
              accentColor="var(--accent)"
              formatValue={(v) => (v >= 60 ? '∞ dB' : `${v} dB`)}
              onChange={setSnrDb}
            />
          </div>

          {scheme === 'AM-LC' && (
            <div>
              <label
                htmlFor={amMethodId}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Detector de Envolvente AM
              </label>
              <select
                id={amMethodId}
                value={amMethod}
                onChange={(e) => setAmMethod(e.target.value as 'hilbert' | 'rectifier')}
                className="studio-input w-full px-3"
              >
                <option value="hilbert">Transformada de Hilbert</option>
                <option value="rectifier">Rectificador + Butterworth LPF</option>
              </select>
            </div>
          )}
        </ToolDrawer>
      </aside>

      <section className="space-y-6 lg:col-span-8">
        {data ? (
          <>
            <div className="grid grid-cols-2 gap-4 border-y border-[var(--border)] py-3.5 sm:grid-cols-4">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  {scheme === 'FM' ? 'BW Carson' : 'Ancho de Banda'}
                </p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--rx-color)]">
                  {data.estimatedBandwidthHz.toFixed(0)} Hz
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)]">
                  {scheme === 'FM' ? `β = ${data.modulationIndex.toFixed(2)}` : `fc = ${data.carrierHz} Hz`}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Correlación ρ</p>
                <p
                  className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
                    data.metrics.pearsonCorrelation >= 0.95
                      ? 'text-[var(--ok-color)]'
                      : 'text-[var(--err-color)]'
                  }`}
                >
                  {data.metrics.pearsonCorrelation.toFixed(4)}
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)]">Fidelidad RX</p>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">SNR Recuperada</p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--tx-color)]">
                  {data.metrics.snrDb.toFixed(1)} dB
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)]">
                  MSE = {data.metrics.mse.toFixed(4)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Traslación Espectral</p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                  {data.carrierSpectrum.dominantFrequencyHz.toFixed(0)} Hz
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)]">BB → Pasabanda</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <OscilloscopeCanvas
                samples={data.modulatedWaveform}
                fs={data.fs}
                title={`Onda Modulada ${data.scheme} s(t)`}
                defaultWindowMs={15}
              />
              <OscilloscopeCanvas
                samples={data.originalSignal}
                quantized={data.recoveredSignal}
                fs={data.fs}
                title="Mensaje TX vs Recuperado RX"
                defaultWindowMs={40}
              />
            </div>

            <ToolDrawer
              title="Espectros Banda Base y Pasabanda"
              hint="FFT comparativo"
            >
              <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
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
            </ToolDrawer>
          </>
        ) : (
          <div className="flex h-64 items-center justify-center text-sm text-[var(--text-secondary)]">
            {busy ? 'Modulando onda continua CW en Python...' : 'Preparando transceptor...'}
          </div>
        )}
      </section>
    </div>
  );
}

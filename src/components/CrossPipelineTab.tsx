'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileCode2,
  FileJson,
  Image as ImageIcon,
  Layers,
  Package,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import { playSignalAudio } from '@/audio/webAudioEngine';
import { ConstellationCanvas } from '@/components/canvas/ConstellationCanvas';
import { EyeDiagramCanvas } from '@/components/canvas/EyeDiagramCanvas';
import { OscilloscopeCanvas } from '@/components/canvas/OscilloscopeCanvas';
import { SpectrumCanvas } from '@/components/canvas/SpectrumCanvas';
import { ImageSplitCompare } from '@/components/ui/ImageSplitCompare';
import { PatchRailFlow, PipelineNodeId } from '@/components/ui/PatchRailFlow';
import { TactileKnob } from '@/components/ui/TactileKnob';
import { pyodideDsp } from '@/lib/pyodideClient';

export interface CrossPresetConfig {
  id: string;
  pattern?: 'target' | 'bars' | 'checkerboard' | 'gradient';
  codec?: 'none' | 'rle' | 'huffman' | 'dct-8x8';
  modulation?: 'BPSK' | 'QPSK' | 'FSK' | 'ASK';
  snrDb?: number;
  useSampleArt?: boolean;
}

interface CrossPipelineResponse {
  width: number;
  height: number;
  originalPixels: number[];
  reconstructedPixels: number[];
  compression: {
    codec: string;
    originalBytes: number;
    compressedBytes: number;
    compressionRatio: number;
    savingsPercent: number;
    shannonEntropyBitsPerByte: number;
    syncLost: boolean;
    compressedBytesHex: string;
    compressedRaw: number[];
    dspbinBase64: string;
    dspbinBytesLength: number;
    svgString: string;
  };
  modulation: {
    scheme: 'ASK' | 'FSK' | 'BPSK' | 'QPSK';
    carrierHz: number;
    fs: number;
    symbolRateBaud: number;
    estimatedBandwidthHz: number;
    idealConstellation: [number, number][];
    waveformPreview: number[];
    audioWaveform: number[];
    durationSec: number;
    actualSnrDb: number;
  };
  spectrum: {
    frequencies: number[];
    magnitudesDb: number[];
    dominantFrequencyHz: number;
    bandwidthHz: number;
  };
  demodulation: {
    rxConstellation: [number, number][];
    eyeTraces: number[][];
    txBitsPreview: number[];
    rxBitsPreview: number[];
  };
  metrics: {
    mse: number;
    rmse: number;
    snrDb: number;
    psnrDb: number;
    ber: number;
    bitErrors: number;
    totalBits: number;
    pearsonCorrelation: number;
  };
}

export function CrossPipelineTab({
  pyodideReady,
  externalPreset,
  onError,
}: {
  pyodideReady: boolean;
  externalPreset?: CrossPresetConfig | null;
  onError: (msg: string | null) => void;
}) {
  const [pattern, setPattern] = useState<'target' | 'bars' | 'checkerboard' | 'gradient'>('bars');
  const [resolution, setResolution] = useState<24 | 32 | 48>(32);
  const [bitDepth, setBitDepth] = useState(8);
  const [codec, setCodec] = useState<'none' | 'rle' | 'huffman' | 'dct-8x8'>('huffman');
  const [dctQuality, setDctQuality] = useState(75);
  const [modulation, setModulation] = useState<'BPSK' | 'QPSK' | 'FSK' | 'ASK'>('QPSK');
  const [snrDb, setSnrDb] = useState(60);
  const [carrierHz, setCarrierHz] = useState(1500);
  const [activeNode, setActiveNode] = useState<PipelineNodeId>('modulate');
  const [uploadedImg, setUploadedImg] = useState<{
    pixels: number[];
    width: number;
    height: number;
    label: string;
  } | null>(null);
  const [data, setData] = useState<CrossPipelineResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const reconCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const loadSampleFromUrl = useCallback(
    (url: string, dim: number, label: string) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = dim;
        canvas.height = dim;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, dim, dim);
        const imgData = ctx.getImageData(0, 0, dim, dim);
        setUploadedImg({
          pixels: Array.from(imgData.data),
          width: dim,
          height: dim,
          label,
        });
      };
      img.src = url;
    },
    []
  );

  useEffect(() => {
    if (!externalPreset) return;
    if (externalPreset.pattern) {
      setUploadedImg(null);
      setPattern(externalPreset.pattern);
    }
    if (externalPreset.codec) setCodec(externalPreset.codec);
    if (externalPreset.modulation) setModulation(externalPreset.modulation);
    if (typeof externalPreset.snrDb === 'number') setSnrDb(externalPreset.snrDb);
    if (externalPreset.useSampleArt) {
      loadSampleFromUrl('/assets/sample-scanner-art.jpg', 32, 'Studio Art');
    }
  }, [externalPreset, loadSampleFromUrl]);

  const runPipeline = useCallback(async () => {
    if (!pyodideReady) return;
    setBusy(true);
    onError(null);
    try {
      const res = await pyodideDsp.call<CrossPipelineResponse>('runCrossPipeline', {
        pattern,
        width: uploadedImg ? uploadedImg.width : resolution,
        height: uploadedImg ? uploadedImg.height : resolution,
        bitDepth,
        codec,
        dctQuality,
        modulation,
        snrDb,
        carrierHz,
        symbolRateBaud: 500,
        samplesPerBit: 16,
        pixels: uploadedImg?.pixels ?? null,
        label: uploadedImg?.label ?? pattern,
      });
      setData(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [
    pyodideReady,
    pattern,
    resolution,
    bitDepth,
    codec,
    dctQuality,
    modulation,
    snrDb,
    carrierHz,
    uploadedImg,
    onError,
  ]);

  useEffect(() => {
    void runPipeline();
  }, [runPipeline]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const dim = resolution;
      const canvas = document.createElement('canvas');
      canvas.width = dim;
      canvas.height = dim;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, dim, dim);
      const imgData = ctx.getImageData(0, 0, dim, dim);
      setUploadedImg({
        pixels: Array.from(imgData.data),
        width: dim,
        height: dim,
        label: file.name,
      });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportModulatedWav = async () => {
    if (!data) return;
    const b64 = await pyodideDsp.call<string>('exportWavBase64', {
      samples: data.modulation.audioWaveform,
      fs: data.modulation.fs,
      bitDepth: 16,
    });
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    triggerDownload(
      new Blob([bytes], { type: 'audio/wav' }),
      `scanner_${data.modulation.scheme}_snr${snrDb}.wav`
    );
  };

  const exportReconstructedPng = () => {
    const canvas = reconCanvasRef.current;
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) triggerDownload(blob, `scanner_rx_${modulation}.png`);
    }, 'image/png');
  };

  const exportDspBin = () => {
    if (!data) return;
    const bin = atob(data.compression.dspbinBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    triggerDownload(new Blob([bytes], { type: 'application/octet-stream' }), 'scanner_packet.dspbin');
  };

  const exportSvg = () => {
    if (!data) return;
    triggerDownload(
      new Blob([data.compression.svgString], { type: 'image/svg+xml' }),
      `scanner_vector_${modulation}.svg`
    );
  };

  const exportAuditJson = () => {
    if (!data) return;
    const report = {
      timestamp: new Date().toISOString(),
      resolution: `${data.width}x${data.height}`,
      bitDepthPerChannel: bitDepth,
      compression: {
        codec: data.compression.codec,
        originalBytes: data.compression.originalBytes,
        compressedBytes: data.compression.compressedBytes,
        compressionRatio: data.compression.compressionRatio,
        savingsPercent: data.compression.savingsPercent,
        shannonEntropy: data.compression.shannonEntropyBitsPerByte,
      },
      modulation: {
        scheme: data.modulation.scheme,
        carrierHz: data.modulation.carrierHz,
        symbolRateBaud: data.modulation.symbolRateBaud,
        estimatedBandwidthHz: data.modulation.estimatedBandwidthHz,
        channelSnrDb: data.modulation.actualSnrDb,
      },
      auditMetrics: data.metrics,
    };
    triggerDownload(
      new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
      `scanner_metrics_${modulation}.json`
    );
  };

  return (
    <div className="mt-6 space-y-5">
      {/* Patch Rail de Flujo Interactivo */}
      <PatchRailFlow
        activeNode={activeNode}
        onSelectNode={setActiveNode}
        summaryBadges={
          data
            ? {
                intake: `${data.width}×${data.height} · ${bitDepth}b`,
                compress: `${data.compression.codec} (${data.compression.compressionRatio.toFixed(1)}×)`,
                modulate: `${data.modulation.scheme} @ ${data.modulation.carrierHz} Hz`,
                channel: snrDb >= 60 ? 'Ideal (∞)' : `AWGN ${snrDb} dB`,
                demodulate: `BW ${data.modulation.estimatedBandwidthHz.toFixed(0)} Hz`,
                audit: `BER ${(data.metrics.ber * 100).toFixed(2)}%`,
              }
            : undefined
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Panel Hardware de Controles */}
        <aside className="double-bezel-shell lg:col-span-4">
          <div className="double-bezel-core space-y-4 p-5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <Layers className="h-4 w-4 text-[#ff5500]" /> Consola de Transmisión
              </h2>
              {uploadedImg && (
                <button
                  type="button"
                  onClick={() => setUploadedImg(null)}
                  className="font-mono text-[11px] text-amber-300 underline"
                >
                  Patrón
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 transition hover:border-cyan-400/40">
                <Upload className="h-3.5 w-3.5" /> Subir Foto
                <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => loadSampleFromUrl('/assets/sample-scanner-art.jpg', resolution, 'Escultura Neon')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 transition hover:border-[#ff5500]/50"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#ff5500]" /> Arte Demo
              </button>
            </div>

            {!uploadedImg && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={pattern}
                  onChange={(e) =>
                    setPattern(e.target.value as 'target' | 'bars' | 'checkerboard' | 'gradient')
                  }
                  className="rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-2 text-xs"
                >
                  <option value="bars">Barras RGB</option>
                  <option value="target">Objetivo Rojo</option>
                  <option value="checkerboard">Ajedrez</option>
                  <option value="gradient">Gradiente</option>
                </select>
                <select
                  value={resolution}
                  onChange={(e) => setResolution(Number(e.target.value) as 24 | 32 | 48)}
                  className="rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-2 text-xs"
                >
                  <option value={24}>24 × 24 px</option>
                  <option value={32}>32 × 32 px</option>
                  <option value={48}>48 × 48 px</option>
                </select>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  Códec Compresión
                </label>
                <select
                  value={codec}
                  onChange={(e) => setCodec(e.target.value as 'none' | 'rle' | 'huffman' | 'dct-8x8')}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-2 text-xs"
                >
                  <option value="huffman">Huffman (Sin Pérdida)</option>
                  <option value="rle">PackBits RLE</option>
                  <option value="dct-8x8">DCT 8×8 (JPEG)</option>
                  <option value="none">Sin Compresión</option>
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  Modulación CW
                </label>
                <select
                  value={modulation}
                  onChange={(e) => setModulation(e.target.value as 'BPSK' | 'QPSK' | 'FSK' | 'ASK')}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-2 text-xs"
                >
                  <option value="QPSK">QPSK (4-QAM)</option>
                  <option value="BPSK">BPSK (Coherente)</option>
                  <option value="FSK">BFSK (Frecuencias)</option>
                  <option value="ASK">ASK / OOK</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <TactileKnob
                label="Portadora fc"
                value={carrierHz}
                min={1000}
                max={2500}
                step={250}
                unit="Hz"
                accentColor="#38bdf8"
                onChange={setCarrierHz}
              />
              <TactileKnob
                label="Canal AWGN"
                value={snrDb}
                min={-12}
                max={60}
                step={1}
                accentColor="#ff5500"
                formatValue={(v) => (v >= 60 ? '∞ dB' : `${v} dB`)}
                onChange={setSnrDb}
              />
              <TactileKnob
                label="Resolución"
                value={bitDepth}
                min={2}
                max={8}
                step={2}
                unit="bits"
                accentColor="#10b981"
                onChange={setBitDepth}
              />
              {codec === 'dct-8x8' ? (
                <TactileKnob
                  label="Calidad DCT"
                  value={dctQuality}
                  min={15}
                  max={95}
                  step={5}
                  unit="%"
                  accentColor="#a78bfa"
                  onChange={setDctQuality}
                />
              ) : (
                <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-zinc-950/70 px-3 py-2 font-mono text-[10px]">
                  <span className="uppercase text-zinc-500">Entropía H(X)</span>
                  <span className="mt-1 text-sm font-semibold tabular-nums text-violet-300">
                    {data ? `${data.compression.shannonEntropyBitsPerByte.toFixed(2)} b/B` : '—'}
                  </span>
                </div>
              )}
            </div>

            {data && (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    void playSignalAudio(data.modulation.audioWaveform, data.modulation.fs)
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-[#ff5500] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_0_24px_-4px_rgba(255,85,0,0.65)] transition hover:-translate-y-0.5 active:scale-[0.98]"
                >
                  <Play className="h-4 w-4 fill-current" /> Escuchar Transmisión ({data.modulation.durationSec.toFixed(2)}s)
                </button>

                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => void exportModulatedWav()}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-950 px-2 py-2 font-mono text-[10px] text-zinc-200 hover:border-emerald-400/50"
                  >
                    <Download className="h-3 w-3 text-emerald-400" /> .WAV
                  </button>
                  <button
                    type="button"
                    onClick={exportReconstructedPng}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-950 px-2 py-2 font-mono text-[10px] text-zinc-200 hover:border-cyan-400/50"
                  >
                    <ImageIcon className="h-3 w-3 text-cyan-400" /> .PNG
                  </button>
                  <button
                    type="button"
                    onClick={exportSvg}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-950 px-2 py-2 font-mono text-[10px] text-zinc-200 hover:border-pink-400/50"
                  >
                    <FileCode2 className="h-3 w-3 text-pink-400" /> .SVG
                  </button>
                  <button
                    type="button"
                    onClick={exportDspBin}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-950 px-2 py-2 font-mono text-[10px] text-zinc-200 hover:border-violet-400/50"
                  >
                    <Package className="h-3 w-3 text-violet-400" /> .DSPBIN
                  </button>
                  <button
                    type="button"
                    onClick={exportAuditJson}
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-white/10 bg-zinc-950 px-2 py-2 font-mono text-[10px] text-zinc-200 hover:border-amber-400/50"
                  >
                    <FileJson className="h-3 w-3 text-amber-400" /> .JSON
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Escenario Visual Principal */}
        <section className="space-y-4 lg:col-span-8">
          {data ? (
            <>
              {data.compression.syncLost && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    Ruido severo desincronizó el prefijo {data.compression.codec}. Esto demuestra el impacto del ruido AWGN sobre flujos comprimidos sin FEC.
                  </span>
                </div>
              )}

              {/* Tarjetas de Telemetría */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                  <p className="font-mono text-[10px] uppercase text-zinc-400">BER Canal</p>
                  <p
                    className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                      data.metrics.ber === 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {(data.metrics.ber * 100).toFixed(3)}%
                  </p>
                  <p className="font-mono text-[10px] text-zinc-500">
                    {data.metrics.bitErrors} / {data.metrics.totalBits} bits
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                  <p className="font-mono text-[10px] uppercase text-zinc-400">PSNR · Pearson</p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-cyan-300">
                    {data.metrics.psnrDb.toFixed(1)} dB · {data.metrics.pearsonCorrelation.toFixed(3)}
                  </p>
                  <p className="font-mono text-[10px] text-zinc-500">
                    MSE={data.metrics.mse.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                  <p className="font-mono text-[10px] uppercase text-zinc-400">
                    Ratio {data.compression.codec}
                  </p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-emerald-300">
                    {data.compression.compressionRatio.toFixed(2)}× ({data.compression.savingsPercent.toFixed(1)}%)
                  </p>
                  <p className="font-mono text-[10px] text-zinc-500">
                    {data.compression.originalBytes}B → {data.compression.compressedBytes}B
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                  <p className="font-mono text-[10px] uppercase text-zinc-400">Portadora & BW</p>
                  <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#ff884d]">
                    {data.modulation.scheme} @ {data.modulation.carrierHz} Hz
                  </p>
                  <p className="font-mono text-[10px] text-zinc-500">
                    BW≈{data.modulation.estimatedBandwidthHz.toFixed(0)} Hz · {data.modulation.symbolRateBaud.toFixed(0)} Bd
                  </p>
                </div>
              </div>

              {/* Comparador Split-Wipe estilo NVIDIA */}
              <ImageSplitCompare
                leftPixels={data.originalPixels}
                rightPixels={data.reconstructedPixels}
                width={data.width}
                height={data.height}
                rightCanvasRefExternal={reconCanvasRef}
              />

              {/* Revelación Progresiva según nodo activo en PatchRailFlow */}
              {(activeNode === 'modulate' || activeNode === 'intake' || activeNode === 'compress') && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <OscilloscopeCanvas
                    samples={data.modulation.waveformPreview}
                    fs={data.modulation.fs}
                    title={`Señal Modulada Audible (${data.modulation.scheme})`}
                  />
                  <SpectrumCanvas
                    frequencies={data.spectrum.frequencies}
                    magnitudesDb={data.spectrum.magnitudesDb}
                    bandwidthHz={data.spectrum.bandwidthHz}
                  />
                </div>
              )}

              {(activeNode === 'channel' || activeNode === 'demodulate' || activeNode === 'audit') && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <ConstellationCanvas
                    rxPoints={data.demodulation.rxConstellation}
                    idealPoints={data.modulation.idealConstellation}
                    scheme={data.modulation.scheme}
                  />
                  <EyeDiagramCanvas
                    traces={data.demodulation.eyeTraces}
                    scheme={data.modulation.scheme}
                  />
                </div>
              )}

              {activeNode === 'compress' && (
                <div className="rounded-xl border border-white/10 bg-zinc-950/90 p-4 font-mono text-xs text-zinc-300">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400">
                    Paquete Binario .DSPBIN (CRC32 + Cabecera 42B) · {data.compression.dspbinBytesLength} Bytes totales
                  </p>
                  <p className="mt-2 break-all text-[11px] text-cyan-300">
                    HEX PAYLOAD: {data.compression.compressedBytesHex}
                  </p>
                </div>
              )}
            </>
          ) : (
            <div className="flex h-64 items-center justify-center rounded-2xl border border-white/10 bg-zinc-900/50 text-xs text-zinc-400">
              {busy ? 'Procesando en Python WebAssembly...' : 'Iniciando estación...'}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

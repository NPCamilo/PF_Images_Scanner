'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileCode2,
  FileJson,
  Image as ImageIcon,
  Package,
  Play,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import { useAudioPlayback } from '@/audio/useAudioPlayback';
import { ConstellationCanvas } from '@/components/canvas/ConstellationCanvas';
import { EyeDiagramCanvas } from '@/components/canvas/EyeDiagramCanvas';
import { OscilloscopeCanvas } from '@/components/canvas/OscilloscopeCanvas';
import { SpectrumCanvas } from '@/components/canvas/SpectrumCanvas';
import { ImageSplitCompare } from '@/components/ui/ImageSplitCompare';
import { PatchRailFlow, PipelineNodeId } from '@/components/ui/PatchRailFlow';
import { TactileKnob } from '@/components/ui/TactileKnob';
import { ToolDrawer } from '@/components/ui/ToolDrawer';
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
  const uploadId = useId();
  const patternId = useId();
  const resolutionId = useId();
  const codecId = useId();
  const modId = useId();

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
    sourceUrl: string;
  } | null>(null);
  const [data, setData] = useState<CrossPipelineResponse | null>(null);
  const [busy, setBusy] = useState(false);

  const reconCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const { playingKey, progress, togglePlay } = useAudioPlayback(onError);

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
          sourceUrl: url,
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
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        loadSampleFromUrl(reader.result, resolution, file.name);
      }
    };
    reader.readAsDataURL(file);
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

  const isPlayingCross = playingKey === 'cross-cw';

  return (
    <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
      {/* Columna izquierda abierta con acciones principales + desplegables */}
      <aside className="space-y-4 lg:col-span-4 lg:border-r lg:border-[var(--border)] lg:pr-7">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Escáner Cruzado
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Convierte una imagen en onda sonora y vuelve a reconstruirla.
            </p>
          </div>
          {uploadedImg && (
            <button
              type="button"
              onClick={() => setUploadedImg(null)}
              className="min-h-[44px] shrink-0 px-2 font-mono text-xs font-medium text-[var(--rx-color)] underline"
            >
              Usar patrón
            </button>
          )}
        </div>

        {/* Acciones inmediatas siempre visibles */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <label
              htmlFor={uploadId}
              className="file-trigger flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
            >
              <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Subir Foto</span>
              <input
                id={uploadId}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => loadSampleFromUrl('/assets/sample-scanner-art.jpg', resolution, 'Arte Demo')}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
            >
              <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <span>Arte Demo</span>
            </button>
          </div>

          {data && (
            <button
              type="button"
              onClick={() => void togglePlay(data.modulation.audioWaveform, data.modulation.fs, 'cross-cw')}
              className="relative flex min-h-[44px] w-full items-center justify-center gap-2 overflow-hidden rounded-lg bg-[#ff6b1a] px-4 text-sm font-semibold text-[#09090b] transition-colors hover:bg-[#ff5500] active:scale-[0.98]"
            >
              {isPlayingCross && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 bg-black/15 transition-all duration-75"
                  style={{ width: `${Math.round(progress * 100)}%` }}
                />
              )}
              <span className="relative flex items-center gap-2">
                {isPlayingCross ? (
                  <>
                    <Square className="h-4 w-4 fill-current" /> Detener audio ({Math.round(progress * 100)}%)
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" /> Escuchar Transmisión ({data.modulation.durationSec.toFixed(2)}s)
                  </>
                )}
              </span>
            </button>
          )}
        </div>

        {/* Desplegable 1: Fuente y Compresión */}
        <ToolDrawer
          title="Imagen base y compresión"
          hint={`${resolution}×${resolution} · ${codec}`}
        >
          <div className={uploadedImg ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-2 gap-2'}>
            {!uploadedImg && (
              <div>
                <label
                  htmlFor={patternId}
                  className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                >
                  Patrón prueba
                </label>
                <select
                  id={patternId}
                  value={pattern}
                  onChange={(e) =>
                    setPattern(e.target.value as 'target' | 'bars' | 'checkerboard' | 'gradient')
                  }
                  className="studio-input w-full px-2.5"
                >
                  <option value="bars">Barras RGB</option>
                  <option value="target">Objetivo Rojo</option>
                  <option value="checkerboard">Ajedrez</option>
                  <option value="gradient">Gradiente</option>
                </select>
              </div>
            )}
            <div>
              <label
                htmlFor={resolutionId}
                className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Resolución TX/RX
              </label>
              <select
                id={resolutionId}
                value={resolution}
                onChange={(e) => {
                  const nextRes = Number(e.target.value) as 24 | 32 | 48;
                  setResolution(nextRes);
                  if (uploadedImg) {
                    loadSampleFromUrl(uploadedImg.sourceUrl, nextRes, uploadedImg.label);
                  }
                }}
                className="studio-input w-full px-2.5"
              >
                <option value={24}>24 × 24 px</option>
                <option value={32}>32 × 32 px</option>
                <option value={48}>48 × 48 px</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor={codecId}
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Códec de Compresión
            </label>
            <select
              id={codecId}
              value={codec}
              onChange={(e) => setCodec(e.target.value as 'none' | 'rle' | 'huffman' | 'dct-8x8')}
              className="studio-input w-full px-2.5"
            >
              <option value="huffman">Huffman (Sin Pérdida)</option>
              <option value="rle">PackBits RLE</option>
              <option value="dct-8x8">DCT 8×8 (JPEG)</option>
              <option value="none">Sin Compresión</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <TactileKnob
              label="Cuantización"
              value={bitDepth}
              min={2}
              max={8}
              step={2}
              unit="bits"
              accentColor="var(--tx-color)"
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
                accentColor="var(--accent)"
                onChange={setDctQuality}
              />
            ) : (
              <div className="flex flex-col justify-center rounded-lg bg-[var(--surface-elevated)]/70 px-3 py-3 text-center">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Entropía H(X)
                </span>
                <span className="mt-2 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                  {data ? `${data.compression.shannonEntropyBitsPerByte.toFixed(2)} b/B` : '—'}
                </span>
              </div>
            )}
          </div>
        </ToolDrawer>

        {/* Desplegable 2: Modulación y Canal AWGN */}
        <ToolDrawer
          title="Modulación y ruido del canal"
          hint={`${modulation} · ${snrDb >= 60 ? '∞ dB' : `${snrDb} dB`}`}
        >
          <div>
            <label
              htmlFor={modId}
              className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
            >
              Modulación CW
            </label>
            <select
              id={modId}
              value={modulation}
              onChange={(e) => setModulation(e.target.value as 'BPSK' | 'QPSK' | 'FSK' | 'ASK')}
              className="studio-input w-full px-2.5"
            >
              <option value="QPSK">QPSK (4-QAM)</option>
              <option value="BPSK">BPSK (Coherente)</option>
              <option value="FSK">BFSK (Frecuencias)</option>
              <option value="ASK">ASK / OOK</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <TactileKnob
              label="Portadora fc"
              value={carrierHz}
              min={1000}
              max={2500}
              step={250}
              unit="Hz"
              accentColor="var(--tx-color)"
              onChange={setCarrierHz}
            />
            <TactileKnob
              label="Canal AWGN"
              value={snrDb}
              min={-12}
              max={60}
              step={1}
              accentColor="var(--accent)"
              formatValue={(v) => (v >= 60 ? '∞ dB' : `${v} dB`)}
              onChange={setSnrDb}
            />
          </div>
        </ToolDrawer>

        {/* Desplegable 3: Exportación en 5 formatos */}
        {data && (
          <ToolDrawer title="Exportar resultados" hint="5 formatos">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void exportModulatedWav()}
                title="Descargar onda modulada en formato PCM WAV de 16 bits"
                className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
              >
                <span className="flex items-center gap-1.5 font-mono font-semibold">
                  <Download className="h-3.5 w-3.5 text-[var(--tx-color)]" /> .WAV
                </span>
                <span className="text-[var(--text-secondary)]">Audio</span>
              </button>
              <button
                type="button"
                onClick={exportReconstructedPng}
                title="Descargar imagen reconstruida en PNG"
                className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
              >
                <span className="flex items-center gap-1.5 font-mono font-semibold">
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--tx-color)]" /> .PNG
                </span>
                <span className="text-[var(--text-secondary)]">Imagen</span>
              </button>
              <button
                type="button"
                onClick={exportSvg}
                title="Descargar matriz reconstruida como SVG vectorial"
                className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
              >
                <span className="flex items-center gap-1.5 font-mono font-semibold">
                  <FileCode2 className="h-3.5 w-3.5 text-[var(--accent)]" /> .SVG
                </span>
                <span className="text-[var(--text-secondary)]">Vector</span>
              </button>
              <button
                type="button"
                onClick={exportDspBin}
                title="Descargar paquete binario .dspbin con CRC32"
                className="inline-flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
              >
                <span className="flex items-center gap-1.5 font-mono font-semibold">
                  <Package className="h-3.5 w-3.5 text-[var(--text-primary)]" /> .DSPBIN
                </span>
                <span className="text-[var(--text-secondary)]">Binario</span>
              </button>
              <button
                type="button"
                onClick={exportAuditJson}
                title="Descargar reporte completo de métricas BER, PSNR y Pearson en JSON"
                className="col-span-2 inline-flex min-h-[44px] items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
              >
                <span className="flex items-center gap-1.5 font-mono font-semibold">
                  <FileJson className="h-3.5 w-3.5 text-[var(--rx-color)]" /> .JSON
                </span>
                <span className="text-[var(--text-secondary)]">Reporte completo de métricas</span>
              </button>
            </div>
          </ToolDrawer>
        )}
      </aside>

      {/* Escenario visual abierto sin muros de tarjetas */}
      <section className="space-y-6 lg:col-span-8">
        {data ? (
          <>
            {data.compression.syncLost && (
              <div
                role="alert"
                className="flex items-center gap-2.5 rounded-lg border border-[var(--err-color)] bg-[var(--err-tint)] px-4 py-3 text-xs font-medium text-[var(--text-primary)]"
              >
                <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--err-color)]" />
                <span>
                  Ruido severo desincronizó el prefijo {data.compression.codec}. Esto evidencia el impacto del ruido AWGN sobre flujos comprimidos sin corrección de errores FEC.
                </span>
              </div>
            )}

            {/* Telemetría abierta sobre filete horizontal */}
            <div className="grid grid-cols-2 gap-4 border-y border-[var(--border)] py-3.5 sm:grid-cols-4">
              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">BER Canal</p>
                <p
                  className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
                    data.metrics.ber === 0 ? 'text-[var(--ok-color)]' : 'text-[var(--err-color)]'
                  }`}
                >
                  {(data.metrics.ber * 100).toFixed(3)}%
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)]">
                  {data.metrics.bitErrors} / {data.metrics.totalBits} bits
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">PSNR · Pearson</p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--tx-color)]">
                  {data.metrics.psnrDb.toFixed(1)} dB · {data.metrics.pearsonCorrelation.toFixed(3)}
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)]">
                  MSE={data.metrics.mse.toFixed(2)}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">
                  Ratio {data.compression.codec}
                </p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                  {data.compression.compressionRatio.toFixed(2)}× ({data.compression.savingsPercent.toFixed(1)}%)
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)]">
                  {data.compression.originalBytes}B → {data.compression.compressedBytes}B
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-[var(--text-secondary)]">Portadora & BW</p>
                <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--rx-color)]">
                  {data.modulation.scheme} @ {data.modulation.carrierHz} Hz
                </p>
                <p className="font-mono text-xs text-[var(--text-secondary)]">
                  BW≈{data.modulation.estimatedBandwidthHz.toFixed(0)} Hz · {data.modulation.symbolRateBaud.toFixed(0)} Bd
                </p>
              </div>
            </div>

            {/* Protagonista visual: Comparador Split-Wipe */}
            <ImageSplitCompare
              leftPixels={data.originalPixels}
              rightPixels={data.reconstructedPixels}
              width={data.width}
              height={data.height}
              leftLabel={uploadedImg ? 'Original' : 'Original TX'}
              rightLabel={`Reconstruida RX (${data.width}×${data.height})`}
              leftSourceUrl={uploadedImg?.sourceUrl ?? null}
              rightCanvasRefExternal={reconCanvasRef}
            />

            {/* Inspección técnica avanzada bajo desplegable */}
            <ToolDrawer
              title="Inspección avanzada por etapa (ondas, espectro, constelación I/Q y ojo)"
              hint="6 etapas interactivas"
            >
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

              {(activeNode === 'modulate' || activeNode === 'intake' || activeNode === 'compress') && (
                <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
                  <OscilloscopeCanvas
                    samples={data.modulation.waveformPreview}
                    fs={data.modulation.fs}
                    title={`Señal Modulada (${data.modulation.scheme})`}
                    defaultWindowMs={15}
                  />
                  <SpectrumCanvas
                    frequencies={data.spectrum.frequencies}
                    magnitudesDb={data.spectrum.magnitudesDb}
                    bandwidthHz={data.spectrum.bandwidthHz}
                  />
                </div>
              )}

              {(activeNode === 'channel' || activeNode === 'demodulate' || activeNode === 'audit') && (
                <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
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
                <div className="border-t border-[var(--border)] pt-3 font-mono text-xs">
                  <p className="font-medium uppercase tracking-wider text-[var(--text-secondary)]">
                    Paquete Binario .DSPBIN (CRC32 + Cabecera 42B) · {data.compression.dspbinBytesLength} Bytes totales
                  </p>
                  <p className="mt-1.5 break-all text-xs text-[var(--tx-color)]">
                    HEX PAYLOAD: {data.compression.compressedBytesHex}
                  </p>
                </div>
              )}
            </ToolDrawer>
          </>
        ) : (
          <div className="flex h-64 items-center justify-center text-sm text-[var(--text-secondary)]">
            {busy ? 'Procesando en Python WebAssembly...' : 'Iniciando estación...'}
          </div>
        )}
      </section>
    </div>
  );
}

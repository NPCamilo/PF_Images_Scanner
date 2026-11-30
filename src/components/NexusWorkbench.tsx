'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Binary,
  Cpu,
  Download,
  FileCode2,
  Image as ImageIcon,
  Mic,
  Package,
  Play,
  Sliders,
  Sparkles,
  Upload,
  Waves,
  X,
} from 'lucide-react';
import {
  captureMicrophone,
  decodeAudioFileToMono,
  playSignalAudio,
  setUiSfxEnabled,
} from '@/audio/webAudioEngine';
import { AnalogRadioTab } from '@/components/AnalogRadioTab';
import { CrossPipelineTab, CrossPresetConfig } from '@/components/CrossPipelineTab';
import { HeroStage, StudioTabId } from '@/components/HeroStage';
import { BitTraceCanvas } from '@/components/canvas/BitTraceCanvas';
import { ConstellationCanvas } from '@/components/canvas/ConstellationCanvas';
import { EyeDiagramCanvas } from '@/components/canvas/EyeDiagramCanvas';
import { OscilloscopeCanvas } from '@/components/canvas/OscilloscopeCanvas';
import { SpectrogramCanvas } from '@/components/canvas/SpectrogramCanvas';
import { SpectrumCanvas } from '@/components/canvas/SpectrumCanvas';
import { ImageSplitCompare } from '@/components/ui/ImageSplitCompare';
import { TactileKnob } from '@/components/ui/TactileKnob';
import { pyodideDsp, PyodideStatus } from '@/lib/pyodideClient';
import type { LineCodingType, SyntheticWaveformType, WindowType } from '@/types/dsp';

interface AudioScanResponse {
  samples: number[];
  quantized: number[];
  dacReconstructed: number[];
  errorSignal: number[];
  sampledTimes: number[];
  sampledValues: number[];
  fs: number;
  ts: number;
  duration: number;
  nqs: {
    effectiveFs: number;
    effectiveTs: number;
    nyquistMinimumHz: number;
    nyquistSatisfied: boolean;
    nyquistMarginHz: number;
    aliasFrequencyHz: number | null;
  };
  spectrum: {
    frequencies: number[];
    magnitudes: number[];
    magnitudesDb: number[];
    dominantFrequencyHz: number;
    fMaxHz: number;
    bandwidthHz: number;
  };
  spectrogram: {
    times: number[];
    frequencies: number[];
    powerDb: number[][];
  };
  quantization: {
    bitDepth: number;
    numLevels: number;
    stepSizeDelta: number;
    sqnrTheoreticalDb: number;
    sqnrMeasuredDb: number;
    totalBits: number;
    packedBytesLength: number;
    previewBits: number[];
    previewHex: string;
    bitTraceWaveform: number[];
  };
  muLaw: {
    compressionRatio: number;
    savingsPercent: number;
    snrDb: number;
  } | null;
  dac: {
    method: string;
    snrDb: number;
    pearsonCorrelation: number;
    mse: number;
  };
}

interface ImageScanResponse {
  width: number;
  height: number;
  originalPixels: number[];
  reconstructedPixels: number[];
  redMaskPixels: number[];
  redPixelRatio: number;
  rasterSamples: number[];
  spectrum: {
    frequencies: number[];
    magnitudesDb: number[];
    bandwidthHz: number;
  };
  metrics: {
    codec: string;
    bitDepthPerChannel: number;
    totalBits: number;
    rawBytes: number;
    compressedBytes: number;
    compressionRatio: number;
    savingsPercent: number;
    shannonEntropy: number;
    mse: number;
    psnrDb: number;
    previewHex: string;
    dspbinBase64: string;
    svgString: string;
  };
}

interface BitstreamScanResponse {
  bits: number[];
  totalBits: number;
  hexPreview: string;
  waveform: number[];
  fs: number;
  bitRateBps: number;
  coding: string;
  dcMean: number;
  spectrum: {
    frequencies: number[];
    magnitudesDb: number[];
    bandwidthHz: number;
    dominantFrequencyHz: number;
  };
  cw: {
    scheme: string;
    carrierHz: number;
    bandwidthHz: number;
    idealConstellation: [number, number][];
    rxConstellation: [number, number][];
    eyeTraces: number[][];
    ber: number;
    bitErrors: number;
  };
}

function RedMaskPreview({
  pixels,
  width,
  height,
}: {
  pixels: number[];
  width: number;
  height: number;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c || pixels.length === 0) return;
    c.width = width;
    c.height = height;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const imgData = ctx.createImageData(width, height);
    imgData.data.set(new Uint8ClampedArray(pixels));
    ctx.putImageData(imgData, 0, 0);
  }, [pixels, width, height]);

  return (
    <div className="double-bezel-shell">
      <div className="double-bezel-core p-4">
        <p className="mb-3 font-mono text-[11px] uppercase tracking-wider text-rose-300">
          Máscara Canal Rojo Dominante
        </p>
        <canvas
          ref={ref}
          className="mx-auto aspect-square w-full max-w-[300px] rounded-xl border border-white/10 bg-black [image-rendering:pixelated]"
        />
      </div>
    </div>
  );
}

export function NexusWorkbench() {
  const [pyStatus, setPyStatus] = useState<PyodideStatus>({
    status: 'idle',
    message: 'Iniciando motor...',
  });
  const [activeTab, setActiveTab] = useState<StudioTabId>('cross');
  const [heroCollapsed, setHeroCollapsed] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [specsOpen, setSpecsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [crossPreset, setCrossPreset] = useState<CrossPresetConfig | null>(null);

  // Estado Audio & DAC
  const [waveform, setWaveform] = useState<SyntheticWaveformType>('sine');
  const [frequencyHz, setFrequencyHz] = useState(440);
  const [fs, setFs] = useState(8000);
  const [downsampleFactor, setDownsampleFactor] = useState(1);
  const [bitDepth, setBitDepth] = useState(8);
  const [windowType, setWindowType] = useState<WindowType>('hann');
  const [lineCoding, setLineCoding] = useState<LineCodingType>('polar-nrz');
  const [useMuLaw, setUseMuLaw] = useState(false);
  const [dacMethod, setDacMethod] = useState<'sinc' | 'zoh'>('sinc');
  const [importedAudio, setImportedAudio] = useState<{
    samples: number[];
    fs: number;
    label: string;
  } | null>(null);
  const [audioData, setAudioData] = useState<AudioScanResponse | null>(null);
  const [recording, setRecording] = useState(false);

  // Estado Imagen & Códecs
  const [imgPattern, setImgPattern] = useState<'target' | 'bars' | 'checkerboard' | 'gradient'>('target');
  const [imgBitDepth, setImgBitDepth] = useState(8);
  const [imgCodec, setImgCodec] = useState<'rle' | 'huffman' | 'dct-8x8'>('dct-8x8');
  const [imgDctQuality, setImgDctQuality] = useState(75);
  const [uploadedImg, setUploadedImg] = useState<{
    pixels: number[];
    width: number;
    height: number;
    label: string;
  } | null>(null);
  const [imageData, setImageData] = useState<ImageScanResponse | null>(null);

  // Estado Bitstream & Constelación
  const [bitSource, setBitSource] = useState<'prbs' | 'text' | 'hex'>('text');
  const [bitText, setBitText] = useState('SCANNER');
  const [bitHex, setBitHex] = useState('A5 5A F0 0F 3C');
  const [bitRateBps, setBitRateBps] = useState(1000);
  const [bitCoding, setBitCoding] = useState<LineCodingType>('manchester');
  const [bitCwScheme, setBitCwScheme] = useState<'BPSK' | 'QPSK' | 'FSK' | 'ASK'>('QPSK');
  const [bitSnrDb, setBitSnrDb] = useState(18);
  const [bitData, setBitData] = useState<BitstreamScanResponse | null>(null);

  useEffect(() => {
    const unsub = pyodideDsp.onStatusChange(setPyStatus);
    void pyodideDsp.call('init').catch((err) => {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    });
    return unsub;
  }, []);

  const handleToggleSfx = () => {
    setSfxEnabled((prev) => {
      const next = !prev;
      setUiSfxEnabled(next);
      return next;
    });
  };

  const handleTriggerPreset = (presetId: 'photo-qpsk' | 'nyquist-alias' | 'awgn-storm') => {
    if (presetId === 'photo-qpsk') {
      setActiveTab('cross');
      setCrossPreset({
        id: `photo-${Date.now()}`,
        codec: 'huffman',
        modulation: 'QPSK',
        snrDb: 60,
        useSampleArt: true,
      });
    } else if (presetId === 'nyquist-alias') {
      setImportedAudio(null);
      setWaveform('sine');
      setFrequencyHz(1400);
      setFs(8000);
      setDownsampleFactor(4);
      setActiveTab('audio');
    } else {
      setActiveTab('cross');
      setCrossPreset({
        id: `awgn-${Date.now()}`,
        pattern: 'bars',
        codec: 'none',
        modulation: 'BPSK',
        snrDb: -6,
      });
    }
  };

  const executeAudioScan = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await pyodideDsp.call<AudioScanResponse>('runAudioScan', {
        waveform,
        frequencyHz,
        fs: importedAudio ? importedAudio.fs : fs,
        durationSec: 0.08,
        downsampleFactor,
        bitDepth,
        window: windowType,
        lineCoding,
        useMuLaw,
        dacMethod,
        rawSamples: importedAudio?.samples ?? null,
        label: importedAudio?.label ?? 'Sintética',
      });
      setAudioData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [
    waveform,
    frequencyHz,
    fs,
    downsampleFactor,
    bitDepth,
    windowType,
    lineCoding,
    useMuLaw,
    dacMethod,
    importedAudio,
  ]);

  const executeImageScan = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await pyodideDsp.call<ImageScanResponse>('runImageScan', {
        pattern: imgPattern,
        width: uploadedImg ? uploadedImg.width : 64,
        height: uploadedImg ? uploadedImg.height : 64,
        bitDepth: imgBitDepth,
        codec: imgCodec,
        dctQuality: imgDctQuality,
        pixels: uploadedImg?.pixels ?? null,
        label: uploadedImg?.label ?? imgPattern,
      });
      setImageData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [imgPattern, imgBitDepth, imgCodec, imgDctQuality, uploadedImg]);

  const executeBitstreamScan = useCallback(async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await pyodideDsp.call<BitstreamScanResponse>('runBitstreamScan', {
        source: bitSource,
        text: bitText,
        hex: bitHex,
        length: 64,
        bitRateBps,
        lineCoding: bitCoding,
        cwScheme: bitCwScheme,
        snrDb: bitSnrDb,
        carrierHz: 2000,
        samplesPerBit: 16,
      });
      setBitData(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [bitSource, bitText, bitHex, bitRateBps, bitCoding, bitCwScheme, bitSnrDb]);

  useEffect(() => {
    if (pyStatus.status !== 'ready') return;
    if (activeTab === 'audio') void executeAudioScan();
    else if (activeTab === 'image') void executeImageScan();
    else if (activeTab === 'bitstream') void executeBitstreamScan();
  }, [pyStatus.status, activeTab, executeAudioScan, executeImageScan, executeBitstreamScan]);

  const handleAudioUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const decoded = await decodeAudioFileToMono(file);
      setImportedAudio({
        samples: decoded.samples.slice(0, 16384),
        fs: decoded.fs,
        label: file.name,
      });
    } catch (err) {
      setErrorMsg(`No se pudo decodificar el audio: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleMicRecord = async () => {
    setRecording(true);
    setErrorMsg(null);
    try {
      const cap = await captureMicrophone(1400);
      setImportedAudio({
        samples: cap.samples.slice(0, 16384),
        fs: cap.fs,
        label: 'Micrófono en Vivo',
      });
    } catch (err) {
      setErrorMsg(`Micrófono no disponible: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setRecording(false);
    }
  };

  const loadSampleImageIntoTab = (url: string, label: string) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const dim = 64;
      const canvas = document.createElement('canvas');
      canvas.width = dim;
      canvas.height = dim;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, dim, dim);
      const data = ctx.getImageData(0, 0, dim, dim);
      setUploadedImg({
        pixels: Array.from(data.data),
        width: dim,
        height: dim,
        label,
      });
    };
    img.src = url;
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxDim = 96;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(8, Math.round(img.width * scale));
      const h = Math.max(8, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h);
      setUploadedImg({
        pixels: Array.from(data.data),
        width: w,
        height: h,
        label: file.name,
      });
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  const handleExportWav = async () => {
    if (!audioData) return;
    const b64 = await pyodideDsp.call<string>('exportWavBase64', {
      samples: audioData.dacReconstructed,
      fs: audioData.fs,
      bitDepth: 16,
    });
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `image_scanner_${audioData.quantization.bitDepth}bit_${audioData.dac.method}.wav`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadBlobText = (content: string, filename: string, mime: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadBase64 = (b64: string, filename: string) => {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-zinc-950 text-zinc-100">
      {/* Capa 2: Orbes ambientales */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[460px] w-[780px] -translate-x-1/2 rounded-full bg-gradient-to-tr from-cyan-500/15 via-sky-500/10 to-[#ff5500]/15 blur-[130px]" />
        <div className="absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-[#ff5500]/10 blur-[130px]" />
        <div className="absolute inset-0 bg-[radial-gradient(#27272a_1px,transparent_1px)] [background-size:26px_26px] [mask-image:radial-gradient(ellipse_65%_50%_at_50%_0%,#000_60%,transparent_100%)] opacity-45" />
      </div>

      {/* Capa 3: Textura SVG Anti-Banding */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-50 opacity-[0.03] mix-blend-screen"
        style={{
          backgroundImage: `url("data:image/svg+xml;utf8,<svg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`,
        }}
      />

      <main className="relative z-10 mx-auto max-w-7xl px-4 pb-12 pt-4 sm:px-6 lg:px-8">
        <HeroStage
          pyStatus={pyStatus}
          sfxEnabled={sfxEnabled}
          onToggleSfx={handleToggleSfx}
          collapsed={heroCollapsed}
          onToggleCollapse={() => setHeroCollapsed((v) => !v)}
          onTriggerPreset={handleTriggerPreset}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
        />

        {errorMsg && (
          <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {/* TAB 1: ESCÁNER CRUZADO */}
        {activeTab === 'cross' && (
          <CrossPipelineTab
            pyodideReady={pyStatus.status === 'ready'}
            externalPreset={crossPreset}
            onError={setErrorMsg}
          />
        )}

        {/* TAB 2: AUDIO & RECONSTRUCCIÓN DAC */}
        {activeTab === 'audio' && (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <aside className="double-bezel-shell lg:col-span-4">
              <div className="double-bezel-core space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <Waves className="h-4 w-4 text-cyan-400" /> Laboratorio Audio & DAC
                  </h2>
                  {importedAudio && (
                    <button
                      type="button"
                      onClick={() => setImportedAudio(null)}
                      className="font-mono text-[11px] text-amber-300 underline"
                    >
                      Sintética
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 hover:border-cyan-400/40">
                    <Upload className="h-3.5 w-3.5" /> Subir Audio
                    <input type="file" accept="audio/*" onChange={handleAudioUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={handleMicRecord}
                    disabled={recording}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 hover:border-rose-400/40 disabled:opacity-50"
                  >
                    <Mic className="h-3.5 w-3.5 text-rose-400" />
                    {recording ? 'Grabando...' : 'Grabar Voz'}
                  </button>
                </div>

                {!importedAudio && (
                  <select
                    value={waveform}
                    onChange={(e) => setWaveform(e.target.value as SyntheticWaveformType)}
                    className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-xs"
                  >
                    <option value="sine">Senoidal x(t)</option>
                    <option value="cosine">Cosenoidal</option>
                    <option value="square">Cuadrada</option>
                    <option value="triangle">Triangular</option>
                    <option value="sawtooth">Diente de Sierra</option>
                    <option value="chirp">Chirp Lineal (Barrido)</option>
                    <option value="multitone">Multitono</option>
                    <option value="pulse-train">Tren de Pulsos</option>
                  </select>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  {!importedAudio && (
                    <>
                      <TactileKnob
                        label="Frecuencia f₀"
                        value={frequencyHz}
                        min={50}
                        max={3000}
                        step={50}
                        unit="Hz"
                        accentColor="#38bdf8"
                        onChange={setFrequencyHz}
                      />
                      <TactileKnob
                        label="Fs Original"
                        value={fs}
                        min={2000}
                        max={24000}
                        step={1000}
                        unit="Hz"
                        accentColor="#22d3ee"
                        onChange={setFs}
                      />
                    </>
                  )}
                  <TactileKnob
                    label="Diezmado M"
                    value={downsampleFactor}
                    min={1}
                    max={16}
                    step={1}
                    accentColor="#ff5500"
                    formatValue={(v) => `${v}×`}
                    onChange={setDownsampleFactor}
                  />
                  <TactileKnob
                    label="Resolución"
                    value={bitDepth}
                    min={1}
                    max={16}
                    step={1}
                    unit="bits"
                    accentColor="#10b981"
                    onChange={setBitDepth}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-zinc-400">
                      Ventana FFT
                    </label>
                    <select
                      value={windowType}
                      onChange={(e) => setWindowType(e.target.value as WindowType)}
                      className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-2 text-xs"
                    >
                      <option value="hann">Hann</option>
                      <option value="hamming">Hamming</option>
                      <option value="blackman">Blackman</option>
                      <option value="rectangular">Rectangular</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-mono text-[10px] uppercase text-zinc-400">
                      Filtro DAC
                    </label>
                    <select
                      value={dacMethod}
                      onChange={(e) => setDacMethod(e.target.value as 'sinc' | 'zoh')}
                      className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-2 text-xs"
                    >
                      <option value="sinc">Whittaker-Shannon Sinc</option>
                      <option value="zoh">Retención ZOH + LPF</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs">
                  <span className="flex items-center gap-2 text-zinc-200">
                    <Sliders className="h-3.5 w-3.5 text-violet-400" /> Companding μ-law (255)
                  </span>
                  <input
                    type="checkbox"
                    checked={useMuLaw}
                    onChange={(e) => setUseMuLaw(e.target.checked)}
                    className="h-4 w-4 accent-violet-400"
                  />
                </label>

                <select
                  value={lineCoding}
                  onChange={(e) => setLineCoding(e.target.value as LineCodingType)}
                  className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-xs"
                >
                  <option value="polar-nrz">Traza BB: Polar NRZ</option>
                  <option value="unipolar-nrz">Traza BB: Unipolar NRZ</option>
                  <option value="manchester">Traza BB: Manchester</option>
                </select>

                {audioData && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void playSignalAudio(audioData.samples, audioData.fs)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-cyan-500/20 px-3 py-2 text-xs font-medium text-cyan-200 hover:bg-cyan-500/30"
                    >
                      <Play className="h-3.5 w-3.5" /> Original
                    </button>
                    <button
                      type="button"
                      onClick={() => void playSignalAudio(audioData.dacReconstructed, audioData.fs)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#ff5500]/25 px-3 py-2 text-xs font-medium text-[#ff9466] hover:bg-[#ff5500]/35"
                    >
                      <Play className="h-3.5 w-3.5" /> DAC {audioData.dac.method}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportWav()}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 hover:border-emerald-400/50"
                    >
                      <Download className="h-3.5 w-3.5 text-emerald-400" /> .WAV
                    </button>
                  </div>
                )}
              </div>
            </aside>

            <section className="space-y-4 lg:col-span-8">
              {audioData ? (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                      <p className="font-mono text-[10px] uppercase text-zinc-400">Nyquist (NQS)</p>
                      <p
                        className={`mt-1 font-mono text-sm font-semibold tabular-nums ${
                          audioData.nqs.nyquistSatisfied ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {audioData.nqs.nyquistSatisfied
                          ? 'VÁLIDO'
                          : `ALIAS ${audioData.nqs.aliasFrequencyHz?.toFixed(1) ?? ''} Hz`}
                      </p>
                      <p className="font-mono text-[10px] text-zinc-500">
                        Fs={audioData.nqs.effectiveFs} Hz
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                      <p className="font-mono text-[10px] uppercase text-zinc-400">SQNR Teó / Med</p>
                      <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-amber-300">
                        {audioData.quantization.sqnrTheoreticalDb.toFixed(1)} /{' '}
                        {audioData.quantization.sqnrMeasuredDb.toFixed(1)} dB
                      </p>
                      <p className="font-mono text-[10px] text-zinc-500">
                        {audioData.muLaw ? `μ-law ${audioData.muLaw.compressionRatio.toFixed(1)}×` : `Δ=${audioData.quantization.stepSizeDelta.toFixed(4)}`}
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                      <p className="font-mono text-[10px] uppercase text-zinc-400">DAC ({audioData.dac.method})</p>
                      <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-cyan-300">
                        ρ = {audioData.dac.pearsonCorrelation.toFixed(4)}
                      </p>
                      <p className="font-mono text-[10px] text-zinc-500">
                        SNR={audioData.dac.snrDb.toFixed(1)} dB
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-zinc-900/80 p-3">
                      <p className="font-mono text-[10px] uppercase text-zinc-400">Trama Digital</p>
                      <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-violet-300">
                        {audioData.quantization.totalBits} bits
                      </p>
                      <p className="font-mono text-[10px] text-zinc-500">
                        {audioData.quantization.packedBytesLength} Bytes
                      </p>
                    </div>
                  </div>

                  <OscilloscopeCanvas
                    samples={audioData.samples}
                    quantized={audioData.dacReconstructed}
                    sampledTimes={audioData.sampledTimes}
                    sampledValues={audioData.sampledValues}
                    fs={audioData.fs}
                    title={`Señal Original (Cian) · DAC ${audioData.dac.method} (Ámbar) · Muestras x[n]`}
                  />

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SpectrumCanvas
                      frequencies={audioData.spectrum.frequencies}
                      magnitudesDb={audioData.spectrum.magnitudesDb}
                      nyquistMinimumHz={audioData.nqs.nyquistMinimumHz}
                      effectiveFs={audioData.nqs.effectiveFs}
                      aliasFrequencyHz={audioData.nqs.aliasFrequencyHz}
                      bandwidthHz={audioData.spectrum.bandwidthHz}
                    />
                    <SpectrogramCanvas
                      powerDb={audioData.spectrogram.powerDb}
                      maxFreqHz={audioData.fs / 2}
                      durationSec={audioData.duration}
                    />
                  </div>

                  <BitTraceCanvas
                    waveform={audioData.quantization.bitTraceWaveform}
                    bits={audioData.quantization.previewBits}
                    coding={lineCoding}
                  />
                </>
              ) : (
                <div className="flex h-64 items-center justify-center rounded-2xl border border-white/10 bg-zinc-900/50 text-xs text-zinc-400">
                  {busy ? 'Procesando audio en Python...' : 'Preparando estación...'}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: IMAGEN & CÓDECS */}
        {activeTab === 'image' && (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <aside className="double-bezel-shell lg:col-span-4">
              <div className="double-bezel-core space-y-4 p-5">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                    <ImageIcon className="h-4 w-4 text-cyan-400" /> Compresor & Escáner 2D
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
                  <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 hover:border-cyan-400/40">
                    <Upload className="h-3.5 w-3.5" /> Subir PNG/JPG
                    <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                  </label>
                  <button
                    type="button"
                    onClick={() => loadSampleImageIntoTab('/assets/sample-scanner-art.jpg', 'Escultura Neon')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-zinc-950 px-3 py-2 text-xs text-zinc-200 hover:border-[#ff5500]/50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#ff5500]" /> Arte Demo
                  </button>
                </div>

                {!uploadedImg && (
                  <select
                    value={imgPattern}
                    onChange={(e) =>
                      setImgPattern(e.target.value as 'target' | 'bars' | 'checkerboard' | 'gradient')
                    }
                    className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-xs"
                  >
                    <option value="target">Objetivo Concéntrico + Cruz Roja</option>
                    <option value="bars">Barras RGB</option>
                    <option value="checkerboard">Tablero Ajedrez</option>
                    <option value="gradient">Gradiente Suave</option>
                  </select>
                )}

                <div>
                  <label className="block font-mono text-[10px] uppercase text-zinc-400">
                    Algoritmo de Compresión
                  </label>
                  <select
                    value={imgCodec}
                    onChange={(e) => setImgCodec(e.target.value as 'rle' | 'huffman' | 'dct-8x8')}
                    className="mt-1 w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-xs"
                  >
                    <option value="dct-8x8">DCT 2D 8×8 (Con Pérdida estilo JPEG)</option>
                    <option value="huffman">Huffman Canónico (Sin Pérdida)</option>
                    <option value="rle">PackBits RLE (Sin Pérdida)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <TactileKnob
                    label="Bits/Canal"
                    value={imgBitDepth}
                    min={1}
                    max={8}
                    step={1}
                    unit="b"
                    accentColor="#10b981"
                    onChange={setImgBitDepth}
                  />
                  {imgCodec === 'dct-8x8' ? (
                    <TactileKnob
                      label="Calidad DCT"
                      value={imgDctQuality}
                      min={10}
                      max={100}
                      step={5}
                      unit="%"
                      accentColor="#ff5500"
                      onChange={setImgDctQuality}
                    />
                  ) : (
                    <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-zinc-950/70 px-3 py-2 font-mono text-[10px]">
                      <span className="uppercase text-zinc-500">Entropía</span>
                      <span className="mt-1 text-sm font-semibold tabular-nums text-violet-300">
                        {imageData ? `${imageData.metrics.shannonEntropy.toFixed(2)} b/B` : '—'}
                      </span>
                    </div>
                  )}
                </div>

                {imageData && (
                  <>
                    <div className="space-y-1.5 rounded-xl border border-white/10 bg-zinc-950 p-3 font-mono text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Tamaño Original → Códec:</span>
                        <span className="text-cyan-300">
                          {imageData.metrics.rawBytes}B → {imageData.metrics.compressedBytes}B
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Compresión ({imageData.metrics.codec}):</span>
                        <span className="text-emerald-300">
                          {imageData.metrics.compressionRatio.toFixed(2)}× ({imageData.metrics.savingsPercent.toFixed(1)}%)
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">PSNR / MSE:</span>
                        <span className="text-amber-300">
                          {imageData.metrics.psnrDb.toFixed(1)} dB / {imageData.metrics.mse.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Rojo Dominante:</span>
                        <span className="text-rose-300">
                          {(imageData.redPixelRatio * 100).toFixed(1)}%
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => downloadBase64(imageData.metrics.dspbinBase64, 'imagen.dspbin')}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 font-mono text-[11px] text-zinc-200 hover:border-violet-400/50"
                      >
                        <Package className="h-3.5 w-3.5 text-violet-400" /> .DSPBIN
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlobText(imageData.metrics.svgString, 'imagen_vector.svg', 'image/svg+xml')
                        }
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 font-mono text-[11px] text-zinc-200 hover:border-pink-400/50"
                      >
                        <FileCode2 className="h-3.5 w-3.5 text-pink-400" /> .SVG
                      </button>
                    </div>
                  </>
                )}
              </div>
            </aside>

            <section className="space-y-4 lg:col-span-8">
              {imageData ? (
                <>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <ImageSplitCompare
                      leftPixels={imageData.originalPixels}
                      rightPixels={imageData.reconstructedPixels}
                      width={imageData.width}
                      height={imageData.height}
                      leftLabel="Original"
                      rightLabel={`${imageData.metrics.codec}`}
                    />
                    <RedMaskPreview
                      pixels={imageData.redMaskPixels}
                      width={imageData.width}
                      height={imageData.height}
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <OscilloscopeCanvas
                      samples={imageData.rasterSamples}
                      fs={imageData.width}
                      title="Barrido Raster 1D (Luminancia BT.601)"
                    />
                    <SpectrumCanvas
                      frequencies={imageData.spectrum.frequencies}
                      magnitudesDb={imageData.spectrum.magnitudesDb}
                      bandwidthHz={imageData.spectrum.bandwidthHz}
                    />
                  </div>
                </>
              ) : (
                <div className="flex h-64 items-center justify-center rounded-2xl border border-white/10 bg-zinc-900/50 text-xs text-zinc-400">
                  Procesando matriz 2D en Python...
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: BITS & CONSTELACIÓN */}
        {activeTab === 'bitstream' && (
          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <aside className="double-bezel-shell lg:col-span-4">
              <div className="double-bezel-core space-y-4 p-5">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                  <Binary className="h-4 w-4 text-violet-400" /> Analizador de Bits & I/Q
                </h2>

                <select
                  value={bitSource}
                  onChange={(e) => setBitSource(e.target.value as 'prbs' | 'text' | 'hex')}
                  className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 text-xs"
                >
                  <option value="text">Texto UTF-8</option>
                  <option value="hex">Trama Hexadecimal</option>
                  <option value="prbs">Secuencia PRBS (LFSR-16)</option>
                </select>

                {bitSource === 'text' && (
                  <input
                    type="text"
                    value={bitText}
                    onChange={(e) => setBitText(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 font-mono text-xs"
                  />
                )}

                {bitSource === 'hex' && (
                  <input
                    type="text"
                    value={bitHex}
                    onChange={(e) => setBitHex(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-zinc-950 px-3 py-2 font-mono text-xs"
                  />
                )}

                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={bitCoding}
                    onChange={(e) => setBitCoding(e.target.value as LineCodingType)}
                    className="rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-2 text-xs"
                  >
                    <option value="manchester">Manchester</option>
                    <option value="polar-nrz">Polar NRZ-L</option>
                    <option value="unipolar-nrz">Unipolar NRZ</option>
                  </select>
                  <select
                    value={bitCwScheme}
                    onChange={(e) =>
                      setBitCwScheme(e.target.value as 'BPSK' | 'QPSK' | 'FSK' | 'ASK')
                    }
                    className="rounded-lg border border-white/10 bg-zinc-950 px-2.5 py-2 text-xs"
                  >
                    <option value="QPSK">CW: QPSK</option>
                    <option value="BPSK">CW: BPSK</option>
                    <option value="FSK">CW: BFSK</option>
                    <option value="ASK">CW: ASK</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <TactileKnob
                    label="Bitrate Rb"
                    value={bitRateBps}
                    min={300}
                    max={4800}
                    step={300}
                    unit="bps"
                    accentColor="#38bdf8"
                    onChange={setBitRateBps}
                  />
                  <TactileKnob
                    label="Canal AWGN"
                    value={bitSnrDb}
                    min={-10}
                    max={60}
                    step={1}
                    accentColor="#ff5500"
                    formatValue={(v) => (v >= 60 ? '∞ dB' : `${v} dB`)}
                    onChange={setBitSnrDb}
                  />
                </div>

                {bitData && (
                  <div className="space-y-1.5 rounded-xl border border-white/10 bg-zinc-950 p-3 font-mono text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Nivel DC Banda Base:</span>
                      <span className="text-emerald-300">{bitData.dcMean.toFixed(4)} V</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-400">BER ({bitData.cw.scheme}):</span>
                      <span className={bitData.cw.ber === 0 ? 'text-emerald-400' : 'text-rose-400'}>
                        {(bitData.cw.ber * 100).toFixed(2)}% ({bitData.cw.bitErrors}/{bitData.totalBits})
                      </span>
                    </div>
                    <p className="break-all pt-1 text-[10px] text-zinc-500">HEX: {bitData.hexPreview}</p>
                  </div>
                )}
              </div>
            </aside>

            <section className="space-y-4 lg:col-span-8">
              {bitData && (
                <>
                  <BitTraceCanvas
                    waveform={bitData.waveform}
                    bits={bitData.bits}
                    coding={bitData.coding}
                  />
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <ConstellationCanvas
                      rxPoints={bitData.cw.rxConstellation}
                      idealPoints={bitData.cw.idealConstellation}
                      scheme={bitData.cw.scheme}
                    />
                    <EyeDiagramCanvas
                      traces={bitData.cw.eyeTraces}
                      scheme={bitData.cw.scheme}
                    />
                  </div>
                  <SpectrumCanvas
                    frequencies={bitData.spectrum.frequencies}
                    magnitudesDb={bitData.spectrum.magnitudesDb}
                    bandwidthHz={bitData.spectrum.bandwidthHz}
                  />
                </>
              )}
            </section>
          </div>
        )}

        {/* TAB 5: RADIO AM / FM */}
        {activeTab === 'analog' && (
          <AnalogRadioTab pyodideReady={pyStatus.status === 'ready'} onError={setErrorMsg} />
        )}

        {/* Footer Discreto de Producto Abierto */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-xs text-zinc-500">
          <p>
            Project Image Scanner · Motor abierto Python + NumPy WebAssembly en cliente.
          </p>
          <button
            type="button"
            onClick={() => setSpecsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-zinc-900/70 px-3.5 py-1.5 font-mono text-[11px] text-zinc-300 transition hover:border-white/25 hover:text-white"
          >
            <Cpu className="h-3.5 w-3.5 text-cyan-400" /> Especificaciones del Motor
          </button>
        </footer>
      </main>

      {/* Modal Discreto de Especificaciones Técnicas */}
      {specsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="specs-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div className="double-bezel-shell w-full max-w-lg">
            <div className="double-bezel-core p-6">
              <div className="flex items-center justify-between">
                <h3 id="specs-title" className="text-base font-semibold text-white">
                  Arquitectura y Créditos del Motor DSP
                </h3>
                <button
                  type="button"
                  onClick={() => setSpecsOpen(false)}
                  aria-label="Cerrar especificaciones"
                  className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-xs leading-relaxed text-zinc-300">
                <p>
                  <strong>Ejecución Client-Side:</strong> Python 3 + NumPy ejecutándose localmente en Web Worker vía Pyodide WebAssembly, con filtros Butterworth SOS bilineales y señal analítica de Hilbert escritos en NumPy puro (cero dependencias SciPy).
                </p>
                <p>
                  <strong>Capacidades Integradas:</strong> FFT Radix-2, NQS/Aliasing, Cuantización PCM 1–16 bits, Companding μ-law, PackBits RLE, Huffman canónico, DCT 2D 8×8, Contenedor <code>.dspbin</code> CRC32, Modulación BB/AM/FM/ASK/FSK/BPSK/QPSK, Canal AWGN, Reconstrucción Sinc/ZOH y Auditoría BER/PSNR/Pearson.
                </p>
                <p className="border-t border-white/10 pt-3 font-mono text-[11px] text-zinc-400">
                  Universidad Tecnológica de Pereira (UTP) · Comunicaciones I · Equipo: Camilo Ramírez, Ángel Gabriel Burbano, Luis Ospina y Mariano Orrego.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

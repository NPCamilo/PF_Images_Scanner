'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Cpu,
  Download,
  FileCode2,
  Mic,
  Package,
  Play,
  Sliders,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import { useAudioPlayback } from '@/audio/useAudioPlayback';
import {
  captureMicrophone,
  decodeAudioFileToMono,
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
import { ToolDrawer } from '@/components/ui/ToolDrawer';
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
    <div className="space-y-3">
      <div className="flex min-h-[44px] items-center justify-between">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)]">
          <span className="h-2.5 w-2.5 rounded-xs bg-[var(--err-color)]" aria-hidden="true" />
          Máscara Canal Rojo Dominante
        </span>
        <span className="font-mono text-xs text-[var(--text-secondary)]">
          {width}×{height} px
        </span>
      </div>
      <div className="flex justify-center rounded-xl bg-[var(--surface-elevated)]/70 p-4 sm:p-5">
        <canvas
          ref={ref}
          className="aspect-square w-full max-w-[300px] rounded-lg border border-[var(--border-strong)] bg-[var(--canvas-bg)] [image-rendering:pixelated]"
        />
      </div>
    </div>
  );
}

export function NexusWorkbench() {
  const audioUploadId = useId();
  const audioWaveId = useId();
  const audioWinId = useId();
  const audioDacId = useId();
  const audioBbId = useId();
  const imgUploadId = useId();
  const imgPatternId = useId();
  const imgCodecId = useId();
  const bitSourceId = useId();
  const bitInputId = useId();
  const bitCodingId = useId();
  const bitCwId = useId();

  const specsDialogRef = useRef<HTMLDialogElement | null>(null);

  const [pyStatus, setPyStatus] = useState<PyodideStatus>({
    status: 'idle',
    message: 'Iniciando motor...',
  });
  const [activeTab, setActiveTab] = useState<StudioTabId>('cross');
  const [heroCollapsed, setHeroCollapsed] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [crossPreset, setCrossPreset] = useState<CrossPresetConfig | null>(null);

  const { playingKey, togglePlay } = useAudioPlayback(setErrorMsg);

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
    sourceUrl: string;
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

  // Fallback Safari para light-dismiss de <dialog closedby="any">
  useEffect(() => {
    const dialog = specsDialogRef.current;
    if (!dialog) return;
    if ('closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, []);

  const handleToggleSfx = () => {
    setSfxEnabled((prev) => {
      const next = !prev;
      setUiSfxEnabled(next);
      return next;
    });
  };

  const handleSelectTab = (tab: StudioTabId) => {
    setActiveTab(tab);
    if (tab !== 'cross') {
      setHeroCollapsed(true);
    }
  };

  const handleTriggerPreset = (presetId: 'photo-qpsk' | 'nyquist-alias' | 'awgn-storm') => {
    setHeroCollapsed(true);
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
        durationSec: 0.6,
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
        sourceUrl: url,
      });
    };
    img.src = url;
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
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
          sourceUrl: dataUrl,
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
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

  const isPlayingOriginal = playingKey === 'audio-orig';
  const isPlayingDac = playingKey === 'audio-dac';

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <main className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
        <HeroStage
          pyStatus={pyStatus}
          sfxEnabled={sfxEnabled}
          onToggleSfx={handleToggleSfx}
          collapsed={heroCollapsed}
          onToggleCollapse={() => setHeroCollapsed((v) => !v)}
          onTriggerPreset={handleTriggerPreset}
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
        />

        {errorMsg && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-[var(--err-color)] bg-[var(--err-tint)] px-4 py-3 text-sm font-medium text-[var(--text-primary)]"
          >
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
          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <aside className="space-y-4 lg:col-span-4 lg:border-r lg:border-[var(--border)] lg:pr-7">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                    Audio & DAC
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Analiza muestreo Nyquist, aliasing, cuantización PCM y reconstrucción DAC.
                  </p>
                </div>
                {importedAudio && (
                  <button
                    type="button"
                    onClick={() => setImportedAudio(null)}
                    className="min-h-[44px] shrink-0 px-2 font-mono text-xs font-medium text-[var(--rx-color)] underline"
                  >
                    Sintética
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <label
                    htmlFor={audioUploadId}
                    className="file-trigger flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
                  >
                    <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Subir Audio</span>
                    <input
                      id={audioUploadId}
                      type="file"
                      accept="audio/*"
                      onChange={handleAudioUpload}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleMicRecord}
                    disabled={recording}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--err-color)] disabled:opacity-50"
                  >
                    <Mic className="h-4 w-4 text-[var(--err-color)]" aria-hidden="true" />
                    <span>{recording ? 'Grabando...' : 'Grabar Voz'}</span>
                  </button>
                </div>

                {!importedAudio && (
                  <div>
                    <label
                      htmlFor={audioWaveId}
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Forma de onda
                    </label>
                    <select
                      id={audioWaveId}
                      value={waveform}
                      onChange={(e) => setWaveform(e.target.value as SyntheticWaveformType)}
                      className="studio-input w-full px-3"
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
                  </div>
                )}

                {audioData && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => void togglePlay(audioData.samples, audioData.fs, 'audio-orig')}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
                    >
                      {isPlayingOriginal ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" /> Detener
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 text-[var(--tx-color)]" /> Original
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void togglePlay(audioData.dacReconstructed, audioData.fs, 'audio-dac')}
                      className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#ff6b1a] px-3 text-sm font-semibold text-[#09090b] transition-colors hover:bg-[#ff5500]"
                    >
                      {isPlayingDac ? (
                        <>
                          <Square className="h-3.5 w-3.5 fill-current" /> Detener DAC
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5 fill-current" /> DAC {audioData.dac.method}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportWav()}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
                    >
                      <Download className="h-3.5 w-3.5 text-[var(--tx-color)]" /> .WAV
                    </button>
                  </div>
                )}
              </div>

              <ToolDrawer
                title="Frecuencia, muestreo y resolución"
                hint={`${frequencyHz} Hz · M=${downsampleFactor}× · ${bitDepth}b`}
              >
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
                        accentColor="var(--tx-color)"
                        onChange={setFrequencyHz}
                      />
                      <TactileKnob
                        label="Fs Original"
                        value={fs}
                        min={2000}
                        max={24000}
                        step={1000}
                        unit="Hz"
                        accentColor="var(--tx-color)"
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
                    accentColor="var(--accent)"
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
                    accentColor="var(--tx-color)"
                    onChange={setBitDepth}
                  />
                </div>
              </ToolDrawer>

              <ToolDrawer
                title="Ventana FFT, filtro DAC y código BB"
                hint={`${windowType} · ${dacMethod.toUpperCase()}`}
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor={audioWinId}
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Ventana FFT
                    </label>
                    <select
                      id={audioWinId}
                      value={windowType}
                      onChange={(e) => setWindowType(e.target.value as WindowType)}
                      className="studio-input w-full px-2.5"
                    >
                      <option value="hann">Hann</option>
                      <option value="hamming">Hamming</option>
                      <option value="blackman">Blackman</option>
                      <option value="rectangular">Rectangular</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor={audioDacId}
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Filtro DAC
                    </label>
                    <select
                      id={audioDacId}
                      value={dacMethod}
                      onChange={(e) => setDacMethod(e.target.value as 'sinc' | 'zoh')}
                      className="studio-input w-full px-2.5"
                    >
                      <option value="sinc">Whittaker-Shannon Sinc</option>
                      <option value="zoh">Retención ZOH + LPF</option>
                    </select>
                  </div>
                </div>

                <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-primary)]">
                  <span className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 text-[var(--tx-color)]" aria-hidden="true" />
                    Companding μ-law (255)
                  </span>
                  <input
                    type="checkbox"
                    checked={useMuLaw}
                    onChange={(e) => setUseMuLaw(e.target.checked)}
                    className="h-5 w-5"
                  />
                </label>

                <div>
                  <label
                    htmlFor={audioBbId}
                    className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Codificación en Banda Base
                  </label>
                  <select
                    id={audioBbId}
                    value={lineCoding}
                    onChange={(e) => setLineCoding(e.target.value as LineCodingType)}
                    className="studio-input w-full px-3"
                  >
                    <option value="polar-nrz">Traza BB: Polar NRZ</option>
                    <option value="unipolar-nrz">Traza BB: Unipolar NRZ</option>
                    <option value="manchester">Traza BB: Manchester</option>
                  </select>
                </div>
              </ToolDrawer>
            </aside>

            <section className="space-y-6 lg:col-span-8">
              {audioData ? (
                <>
                  <div className="grid grid-cols-2 gap-4 border-y border-[var(--border)] py-3.5 sm:grid-cols-4">
                    <div>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">Nyquist (NQS)</p>
                      <p
                        className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
                          audioData.nqs.nyquistSatisfied
                            ? 'text-[var(--ok-color)]'
                            : 'text-[var(--err-color)]'
                        }`}
                      >
                        {audioData.nqs.nyquistSatisfied
                          ? 'VÁLIDO'
                          : `ALIAS ${audioData.nqs.aliasFrequencyHz?.toFixed(1) ?? ''} Hz`}
                      </p>
                      <p className="font-mono text-xs text-[var(--text-secondary)]">
                        Fs={audioData.nqs.effectiveFs} Hz
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">SQNR Teó / Med</p>
                      <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--rx-color)]">
                        {audioData.quantization.sqnrTheoreticalDb.toFixed(1)} /{' '}
                        {audioData.quantization.sqnrMeasuredDb.toFixed(1)} dB
                      </p>
                      <p className="font-mono text-xs text-[var(--text-secondary)]">
                        {audioData.muLaw
                          ? `μ-law ${audioData.muLaw.compressionRatio.toFixed(1)}×`
                          : `Δ=${audioData.quantization.stepSizeDelta.toFixed(4)}`}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">DAC ({audioData.dac.method})</p>
                      <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--tx-color)]">
                        ρ = {audioData.dac.pearsonCorrelation.toFixed(4)}
                      </p>
                      <p className="font-mono text-xs text-[var(--text-secondary)]">
                        SNR={audioData.dac.snrDb.toFixed(1)} dB
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">Trama Digital</p>
                      <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                        {audioData.quantization.totalBits} bits
                      </p>
                      <p className="font-mono text-xs text-[var(--text-secondary)]">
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
                    title={`Señal Original · DAC ${audioData.dac.method} · Muestras x[n]`}
                    defaultWindowMs={15}
                  />

                  <ToolDrawer
                    title="Análisis espectral (FFT, espectrograma STFT) y traza de bits"
                    hint={`f máx ${audioData.spectrum.dominantFrequencyHz.toFixed(0)} Hz`}
                  >
                    <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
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
                    <div className="pt-2">
                      <BitTraceCanvas
                        waveform={audioData.quantization.bitTraceWaveform}
                        bits={audioData.quantization.previewBits}
                        coding={lineCoding}
                      />
                    </div>
                  </ToolDrawer>
                </>
              ) : (
                <div className="flex h-64 items-center justify-center text-sm text-[var(--text-secondary)]">
                  {busy ? 'Procesando audio en Python...' : 'Preparando estación...'}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 3: IMAGEN & CÓDECS */}
        {activeTab === 'image' && (
          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <aside className="space-y-4 lg:col-span-4 lg:border-r lg:border-[var(--border)] lg:pr-7">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                    Imagen & Códecs
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Compara compresión sin pérdida y con pérdida (DCT 8×8) más exportación binaria.
                  </p>
                </div>
                {uploadedImg && (
                  <button
                    type="button"
                    onClick={() => setUploadedImg(null)}
                    className="min-h-[44px] shrink-0 px-2 font-mono text-xs font-medium text-[var(--rx-color)] underline"
                  >
                    Patrón
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <label
                    htmlFor={imgUploadId}
                    className="file-trigger flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
                  >
                    <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Subir PNG/JPG</span>
                    <input
                      id={imgUploadId}
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => loadSampleImageIntoTab('/assets/sample-scanner-art.jpg', 'Arte Demo')}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                  >
                    <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
                    <span>Arte Demo</span>
                  </button>
                </div>

                <div>
                  <label
                    htmlFor={imgCodecId}
                    className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Algoritmo de Compresión
                  </label>
                  <select
                    id={imgCodecId}
                    value={imgCodec}
                    onChange={(e) => setImgCodec(e.target.value as 'rle' | 'huffman' | 'dct-8x8')}
                    className="studio-input w-full px-3"
                  >
                    <option value="dct-8x8">DCT 2D 8×8 (Con Pérdida estilo JPEG)</option>
                    <option value="huffman">Huffman Canónico (Sin Pérdida)</option>
                    <option value="rle">PackBits RLE (Sin Pérdida)</option>
                  </select>
                </div>
              </div>

              <ToolDrawer
                title="Patrón, bits/canal y calidad"
                hint={`${imgBitDepth}b · ${imgCodec}`}
              >
                {!uploadedImg && (
                  <div>
                    <label
                      htmlFor={imgPatternId}
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Patrón de prueba
                    </label>
                    <select
                      id={imgPatternId}
                      value={imgPattern}
                      onChange={(e) =>
                        setImgPattern(e.target.value as 'target' | 'bars' | 'checkerboard' | 'gradient')
                      }
                      className="studio-input w-full px-3"
                    >
                      <option value="target">Objetivo Concéntrico + Cruz Roja</option>
                      <option value="bars">Barras RGB</option>
                      <option value="checkerboard">Tablero Ajedrez</option>
                      <option value="gradient">Gradiente Suave</option>
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <TactileKnob
                    label="Bits/Canal"
                    value={imgBitDepth}
                    min={1}
                    max={8}
                    step={1}
                    unit="b"
                    accentColor="var(--tx-color)"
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
                      accentColor="var(--accent)"
                      onChange={setImgDctQuality}
                    />
                  ) : (
                    <div className="flex flex-col justify-center rounded-lg bg-[var(--surface-elevated)]/70 px-3 py-3 text-center">
                      <span className="text-xs font-medium text-[var(--text-secondary)]">Entropía</span>
                      <span className="mt-2 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                        {imageData ? `${imageData.metrics.shannonEntropy.toFixed(2)} b/B` : '—'}
                      </span>
                    </div>
                  )}
                </div>
              </ToolDrawer>

              {imageData && (
                <ToolDrawer
                  title="Métricas de peso y exportación (.DSPBIN / .SVG)"
                  hint={`${imageData.metrics.compressionRatio.toFixed(1)}×`}
                >
                  <div className="space-y-2 border-b border-[var(--border)] pb-3 font-mono text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">Original → Códec:</span>
                      <span className="font-semibold text-[var(--tx-color)]">
                        {imageData.metrics.rawBytes}B → {imageData.metrics.compressedBytes}B
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">Ahorro:</span>
                      <span className="font-semibold text-[var(--ok-color)]">
                        {imageData.metrics.compressionRatio.toFixed(2)}× ({imageData.metrics.savingsPercent.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">PSNR / MSE:</span>
                      <span className="font-semibold text-[var(--rx-color)]">
                        {imageData.metrics.psnrDb.toFixed(1)} dB / {imageData.metrics.mse.toFixed(2)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-[var(--text-secondary)]">Rojo Dominante:</span>
                      <span className="font-semibold text-[var(--err-color)]">
                        {(imageData.redPixelRatio * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => downloadBase64(imageData.metrics.dspbinBase64, 'imagen.dspbin')}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--tx-color)]"
                    >
                      <Package className="h-4 w-4 text-[var(--tx-color)]" /> .DSPBIN
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlobText(imageData.metrics.svgString, 'imagen_vector.svg', 'image/svg+xml')
                      }
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]"
                    >
                      <FileCode2 className="h-4 w-4 text-[var(--accent)]" /> .SVG
                    </button>
                  </div>
                </ToolDrawer>
              )}
            </aside>

            <section className="space-y-6 lg:col-span-8">
              {imageData ? (
                <>
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    <ImageSplitCompare
                      leftPixels={imageData.originalPixels}
                      rightPixels={imageData.reconstructedPixels}
                      width={imageData.width}
                      height={imageData.height}
                      leftLabel="Original"
                      rightLabel={`Reconstruida (${imageData.metrics.codec})`}
                      leftSourceUrl={uploadedImg?.sourceUrl ?? null}
                    />
                    <RedMaskPreview
                      pixels={imageData.redMaskPixels}
                      width={imageData.width}
                      height={imageData.height}
                    />
                  </div>

                  <ToolDrawer
                    title="Barrido Raster 1D y espectro espacial FFT"
                    hint="Luminancia BT.601"
                  >
                    <div className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-2">
                      <OscilloscopeCanvas
                        samples={imageData.rasterSamples}
                        fs={imageData.width}
                        title="Barrido Raster 1D (Luminancia BT.601)"
                        enableTimeZoom={false}
                      />
                      <SpectrumCanvas
                        frequencies={imageData.spectrum.frequencies}
                        magnitudesDb={imageData.spectrum.magnitudesDb}
                        bandwidthHz={imageData.spectrum.bandwidthHz}
                      />
                    </div>
                  </ToolDrawer>
                </>
              ) : (
                <div className="flex h-64 items-center justify-center text-sm text-[var(--text-secondary)]">
                  Procesando matriz 2D en Python...
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: BITS & CONSTELACIÓN */}
        {activeTab === 'bitstream' && (
          <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
            <aside className="space-y-4 lg:col-span-4 lg:border-r lg:border-[var(--border)] lg:pr-7">
              <div>
                <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                  Bits & Constelación
                </h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Visualiza pulsos NRZ/Manchester, dispersión I/Q y apertura del diagrama de ojo.
                </p>
              </div>

              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor={bitSourceId}
                    className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Fuente de bits
                  </label>
                  <select
                    id={bitSourceId}
                    value={bitSource}
                    onChange={(e) => setBitSource(e.target.value as 'prbs' | 'text' | 'hex')}
                    className="studio-input w-full px-3"
                  >
                    <option value="text">Texto UTF-8</option>
                    <option value="hex">Trama Hexadecimal</option>
                    <option value="prbs">Secuencia PRBS (LFSR-16)</option>
                  </select>
                </div>

                {bitSource === 'text' && (
                  <div>
                    <label
                      htmlFor={bitInputId}
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Mensaje UTF-8
                    </label>
                    <input
                      id={bitInputId}
                      type="text"
                      value={bitText}
                      onChange={(e) => setBitText(e.target.value)}
                      className="studio-input w-full px-3 font-mono"
                    />
                  </div>
                )}

                {bitSource === 'hex' && (
                  <div>
                    <label
                      htmlFor={bitInputId}
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Bytes Hexadecimales
                    </label>
                    <input
                      id={bitInputId}
                      type="text"
                      value={bitHex}
                      onChange={(e) => setBitHex(e.target.value)}
                      className="studio-input w-full px-3 font-mono"
                    />
                  </div>
                )}
              </div>

              <ToolDrawer
                title="Código de línea y portadora CW"
                hint={`${bitCoding} · ${bitCwScheme}`}
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor={bitCodingId}
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Código Línea
                    </label>
                    <select
                      id={bitCodingId}
                      value={bitCoding}
                      onChange={(e) => setBitCoding(e.target.value as LineCodingType)}
                      className="studio-input w-full px-2.5"
                    >
                      <option value="manchester">Manchester</option>
                      <option value="polar-nrz">Polar NRZ-L</option>
                      <option value="unipolar-nrz">Unipolar NRZ</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor={bitCwId}
                      className="mb-1 block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Modulación CW
                    </label>
                    <select
                      id={bitCwId}
                      value={bitCwScheme}
                      onChange={(e) =>
                        setBitCwScheme(e.target.value as 'BPSK' | 'QPSK' | 'FSK' | 'ASK')
                      }
                      className="studio-input w-full px-2.5"
                    >
                      <option value="QPSK">CW: QPSK</option>
                      <option value="BPSK">CW: BPSK</option>
                      <option value="FSK">CW: BFSK</option>
                      <option value="ASK">CW: ASK</option>
                    </select>
                  </div>
                </div>
              </ToolDrawer>

              <ToolDrawer
                title="Velocidad Rb y ruido AWGN"
                hint={`${bitRateBps} bps · ${bitSnrDb >= 60 ? '∞ dB' : `${bitSnrDb} dB`}`}
              >
                <div className="grid grid-cols-2 gap-2.5">
                  <TactileKnob
                    label="Bitrate Rb"
                    value={bitRateBps}
                    min={300}
                    max={4800}
                    step={300}
                    unit="bps"
                    accentColor="var(--tx-color)"
                    onChange={setBitRateBps}
                  />
                  <TactileKnob
                    label="Canal AWGN"
                    value={bitSnrDb}
                    min={-10}
                    max={60}
                    step={1}
                    accentColor="var(--accent)"
                    formatValue={(v) => (v >= 60 ? '∞ dB' : `${v} dB`)}
                    onChange={setBitSnrDb}
                  />
                </div>
              </ToolDrawer>
            </aside>

            <section className="space-y-6 lg:col-span-8">
              {bitData && (
                <>
                  <div className="grid grid-cols-2 gap-4 border-y border-[var(--border)] py-3.5 sm:grid-cols-3">
                    <div>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">Nivel DC Banda Base</p>
                      <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
                        {bitData.dcMean.toFixed(4)} V
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-[var(--text-secondary)]">
                        BER ({bitData.cw.scheme})
                      </p>
                      <p
                        className={`mt-0.5 font-mono text-base font-semibold tabular-nums ${
                          bitData.cw.ber === 0 ? 'text-[var(--ok-color)]' : 'text-[var(--err-color)]'
                        }`}
                      >
                        {(bitData.cw.ber * 100).toFixed(2)}% ({bitData.cw.bitErrors}/{bitData.totalBits})
                      </p>
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <p className="text-xs font-medium text-[var(--text-secondary)]">Trama HEX</p>
                      <p className="mt-0.5 truncate font-mono text-xs text-[var(--text-primary)]">
                        {bitData.hexPreview}
                      </p>
                    </div>
                  </div>

                  <BitTraceCanvas
                    waveform={bitData.waveform}
                    bits={bitData.bits}
                    coding={bitData.coding}
                  />

                  <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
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

                  <ToolDrawer title="Espectro de potencia Banda Base" hint="FFT">
                    <div className="pt-2">
                      <SpectrumCanvas
                        frequencies={bitData.spectrum.frequencies}
                        magnitudesDb={bitData.spectrum.magnitudesDb}
                        bandwidthHz={bitData.spectrum.bandwidthHz}
                      />
                    </div>
                  </ToolDrawer>
                </>
              )}
            </section>
          </div>
        )}

        {/* TAB 5: RADIO AM / FM */}
        {activeTab === 'analog' && (
          <AnalogRadioTab pyodideReady={pyStatus.status === 'ready'} onError={setErrorMsg} />
        )}

        {/* Footer Minimalista */}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border)] pt-6 text-xs text-[var(--text-secondary)]">
          <p>Project Image Scanner · Motor abierto Python + NumPy WebAssembly en cliente.</p>
          <button
            type="button"
            onClick={() => specsDialogRef.current?.showModal()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)]"
          >
            <Cpu className="h-4 w-4 text-[var(--tx-color)]" aria-hidden="true" />
            <span>Especificaciones del Motor</span>
          </button>
        </footer>
      </main>

      {/* Diálogo Modal Nativo <dialog closedby="any"> */}
      <dialog
        ref={specsDialogRef}
        closedby="any"
        aria-labelledby="specs-title"
      >
        <div className="p-6">
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-3">
            <h2
              id="specs-title"
              className="font-display text-base font-semibold text-[var(--text-primary)]"
            >
              Arquitectura y Créditos del Motor DSP
            </h2>
            <button
              type="button"
              onClick={() => specsDialogRef.current?.close()}
              aria-label="Cerrar especificaciones"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            <p>
              <strong className="font-semibold text-[var(--text-primary)]">Ejecución Client-Side:</strong>{' '}
              Python 3 + NumPy ejecutándose localmente en Web Worker vía Pyodide WebAssembly, con filtros Butterworth SOS bilineales y señal analítica de Hilbert escritos en NumPy puro (cero dependencias SciPy).
            </p>
            <p>
              <strong className="font-semibold text-[var(--text-primary)]">Capacidades Integradas:</strong>{' '}
              FFT Radix-2, NQS/Aliasing, Cuantización PCM 1–16 bits, Companding μ-law, PackBits RLE, Huffman canónico, DCT 2D 8×8, Contenedor <code>.dspbin</code> CRC32, Modulación BB/AM/FM/ASK/FSK/BPSK/QPSK, Canal AWGN, Reconstrucción Sinc/ZOH y Auditoría BER/PSNR/Pearson.
            </p>
            <p className="border-t border-[var(--border)] pt-3 font-mono text-xs text-[var(--text-secondary)]">
              Universidad Tecnológica de Pereira (UTP) · Comunicaciones I · Equipo: Camilo Ramírez, Ángel Gabriel Burbano, Luis Ospina y Mariano Orrego.
            </p>
          </div>
        </div>
      </dialog>
    </div>
  );
}

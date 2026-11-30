"""
Puente de invocación JS <-> Pyodide para ejecutar el motor Python 100% en navegador.
Integra los 4 paquetes del equipo: Core, Compresión, Modulación y Demodulación.
"""

import base64
from typing import Any, Dict, Literal
import numpy as np

from dsp_engine.compression import (
    compress_dct_image,
    compress_huffman_image,
    compress_mu_law,
    compress_rle_image,
    compute_image_mse_psnr,
    compute_shannon_entropy,
    decompress_dct_image,
    decompress_huffman_image,
    decompress_mu_law,
    decompress_rle_image,
    export_svg_string,
    pack_dspbin,
)
from dsp_engine.contracts import ImageMatrix, Signal1D
from dsp_engine.core import (
    bits_to_hex,
    bitstream_to_image,
    compute_spectrogram,
    compute_spectrum,
    encode_wav_bytes,
    execute_cross_pipeline,
    extract_red_dominant_mask,
    generate_prbs,
    generate_synthetic_signal,
    generate_test_image,
    hex_to_bits,
    image_to_bitstream,
    image_to_signal_vector,
    pack_bits_to_bytes,
    quantize_pcm,
    simulate_sampling_nqs,
    text_to_bits,
)
from dsp_engine.demodulation import (
    compute_audit_metrics,
    demodulate_analog,
    demodulate_digital,
    reconstruct_dac,
)
from dsp_engine.modulation import (
    encode_baseband,
    modulate_am_lc,
    modulate_am_sc,
    modulate_ask,
    modulate_bpsk,
    modulate_fm,
    modulate_fsk,
    modulate_qpsk,
    simulate_awgn_channel,
)


def _build_or_load_signal(params: Dict[str, Any]) -> tuple[Signal1D, float | None]:
    raw_samples = params.get("rawSamples")
    fs = float(params.get("fs", 8000.0))
    if raw_samples is not None and len(raw_samples) > 0:
        samples = np.asarray(raw_samples, dtype=np.float64)
        max_len = int(params.get("maxSamples", 32768))
        if len(samples) > max_len:
            samples = samples[:max_len]
        sig = Signal1D(
            id="sig-imported",
            samples=samples,
            fs=fs,
            ts=1.0 / fs,
            duration=len(samples) / fs,
            is_discrete=False,
            label=str(params.get("label", "Señal Externa")),
        )
        return sig, None

    freq_hz = float(params.get("frequencyHz", 440.0))
    waveform = params.get("waveform", "sine")
    sig = generate_synthetic_signal(
        waveform=waveform,
        amplitude=float(params.get("amplitude", 1.0)),
        frequency_hz=freq_hz,
        secondary_frequency_hz=params.get("secondaryFrequencyHz"),
        phase_rad=float(params.get("phaseRad", 0.0)),
        dc_offset=float(params.get("dcOffset", 0.0)),
        duration_sec=float(params.get("durationSec", 0.08)),
        fs=fs,
    )
    known_fmax = freq_hz if waveform in ("sine", "cosine") else None
    return sig, known_fmax


def run_audio_signal_scan(params: Dict[str, Any]) -> Dict[str, Any]:
    """
    Escaneo integral de Audio / Señal x(t) y x[n]:
    Admisión/Síntesis -> NQS -> PCM o Companding μ-law -> Reconstrucción DAC Sinc/ZOH -> FFT -> STFT.
    """
    sig, known_fmax = _build_or_load_signal(params)
    downsample = int(params.get("downsampleFactor", 1))
    bit_depth = int(params.get("bitDepth", 8))
    window = params.get("window", "hann")
    line_coding = params.get("lineCoding", "polar-nrz")
    use_mulaw = bool(params.get("useMuLaw", False))
    dac_method: Literal["sinc", "zoh"] = "zoh" if params.get("dacMethod") == "zoh" else "sinc"

    nqs = simulate_sampling_nqs(sig, downsample_factor=downsample, known_max_freq_hz=known_fmax)
    spec = compute_spectrum(sig, window=window, reference_max_freq_hz=known_fmax)
    stft = compute_spectrogram(
        sig,
        window_size=min(256, max(32, len(sig.samples) // 8)),
        hop_size=64,
        window=window,
    )

    sampled_sig = Signal1D(
        id="sig-sampled",
        samples=nqs.sampled_values,
        fs=nqs.effective_fs,
        ts=nqs.effective_ts,
        duration=len(nqs.sampled_values) * nqs.effective_ts,
        is_discrete=True,
        label="Muestreada NQS",
    )
    pcm = quantize_pcm(sampled_sig, bit_depth=bit_depth)

    mulaw_info: Dict[str, Any] | None = None
    active_quantized = pcm.quantized
    if use_mulaw and bit_depth >= 2:
        compressed_mu = compress_mu_law(sampled_sig, mu=255.0, compressed_bit_depth=bit_depth, original_bit_depth=16)
        recovered_mu = decompress_mu_law(compressed_mu)
        active_quantized = recovered_mu.samples
        mu_metrics = compute_audit_metrics(tx_signal=sampled_sig.samples, rx_signal=active_quantized)
        mulaw_info = {
            "compressionRatio": float(compressed_mu.compression_ratio),
            "savingsPercent": float(compressed_mu.savings_percent),
            "snrDb": min(99.9, float(mu_metrics.snr_db)),
        }

    # Reconstrucción DAC (Sinc Whittaker-Shannon o ZOH) a la frecuencia original
    dac_sig = reconstruct_dac(
        active_quantized,
        fs_in=nqs.effective_fs,
        fs_out=sig.fs,
        method=dac_method,
        target_length=len(sig.samples),
    )
    dac_metrics = compute_audit_metrics(tx_signal=sig.samples, rx_signal=dac_sig.samples)

    preview_bits = pcm.bitstream[:96]
    bb_mod = encode_baseband(preview_bits, line_coding=line_coding, symbol_rate_baud=1000.0, samples_per_symbol=12)

    return {
        "samples": sig.samples.tolist(),
        "quantized": active_quantized.tolist(),
        "dacReconstructed": dac_sig.samples.tolist(),
        "errorSignal": pcm.error_signal.tolist(),
        "sampledTimes": nqs.sampled_times.tolist(),
        "sampledValues": nqs.sampled_values.tolist(),
        "fs": sig.fs,
        "ts": sig.ts,
        "duration": sig.duration,
        "nqs": {
            "effectiveFs": nqs.effective_fs,
            "effectiveTs": nqs.effective_ts,
            "nyquistMinimumHz": nqs.nyquist_minimum_hz,
            "nyquistSatisfied": nqs.nyquist_satisfied,
            "nyquistMarginHz": nqs.nyquist_margin_hz,
            "aliasFrequencyHz": nqs.alias_frequency_hz,
        },
        "spectrum": {
            "frequencies": spec.frequencies.tolist(),
            "magnitudes": spec.magnitudes.tolist(),
            "magnitudesDb": spec.magnitudes_db.tolist(),
            "dominantFrequencyHz": spec.dominant_frequency_hz,
            "fMaxHz": spec.f_max_hz,
            "bandwidthHz": spec.bandwidth_hz,
        },
        "spectrogram": {
            "times": stft["times"].tolist(),
            "frequencies": stft["frequencies"].tolist(),
            "powerDb": stft["power_db"].tolist(),
        },
        "quantization": {
            "bitDepth": pcm.bit_depth,
            "numLevels": pcm.num_levels,
            "stepSizeDelta": pcm.step_size_delta,
            "sqnrTheoreticalDb": pcm.sqnr_theoretical_db,
            "sqnrMeasuredDb": pcm.sqnr_measured_db,
            "totalBits": int(pcm.bitstream.size),
            "packedBytesLength": int(pcm.packed_bytes.size),
            "previewBits": preview_bits.tolist(),
            "previewHex": bits_to_hex(pcm.bitstream, max_bytes=24),
            "bitTraceWaveform": bb_mod.waveform.tolist(),
        },
        "muLaw": mulaw_info,
        "dac": {
            "method": dac_method.upper(),
            "snrDb": min(99.9, float(dac_metrics.snr_db)),
            "pearsonCorrelation": float(dac_metrics.pearson_correlation),
            "mse": float(dac_metrics.mse),
        },
    }


def run_analog_transceiver(params: Dict[str, Any]) -> Dict[str, Any]:
    """
    Transceptor Analógico CW Completo (Módulos Ángel + Luis):
    Señal x(t) -> Modulación (AM-LC / AM-SC / FM Carson) -> Canal AWGN -> Demodulación (Hilbert/Coherente/FM) -> Auditoría.
    """
    sig, known_fmax = _build_or_load_signal(params)
    scheme = str(params.get("scheme", "FM"))
    if scheme not in ("AM-LC", "AM-SC", "FM"):
        scheme = "FM"

    carrier_hz = float(params.get("carrierHz", 2200.0))
    mod_index = float(params.get("modulationIndex", 0.8))
    freq_dev_hz = float(params.get("freqDeviationHz", 400.0))
    am_method: Literal["hilbert", "rectifier"] = (
        "rectifier" if params.get("amMethod") == "rectifier" else "hilbert"
    )
    snr_param = params.get("snrDb", 30.0)
    snr_db = float("inf") if snr_param is None or float(snr_param) >= 60.0 else float(snr_param)

    fm_est = known_fmax if known_fmax is not None else compute_spectrum(sig, window="hann").f_max_hz

    if scheme == "AM-LC":
        mod = modulate_am_lc(sig, carrier_hz=carrier_hz, modulation_index=mod_index, message_f_max_hz=fm_est)
    elif scheme == "AM-SC":
        mod = modulate_am_sc(sig, carrier_hz=carrier_hz, message_f_max_hz=fm_est)
    else:
        mod = modulate_fm(sig, carrier_hz=carrier_hz, frequency_deviation_hz=freq_dev_hz, message_f_max_hz=fm_est)

    apply_channel_filter = bool(params.get("channelFilter", False))
    ch = simulate_awgn_channel(
        mod,
        target_snr_db=snr_db,
        seed=int(params.get("seed", 42)),
        filter_bandwidth_hz=mod.estimated_bandwidth_hz * 1.5 if apply_channel_filter else 0.0,
    )
    rx_mod = type(mod)(
        scheme=mod.scheme,
        waveform=ch.noisy_waveform,
        fs=mod.fs,
        carrier_hz=mod.carrier_hz,
        symbol_rate_baud=mod.symbol_rate_baud,
        samples_per_symbol=mod.samples_per_symbol,
        estimated_bandwidth_hz=mod.estimated_bandwidth_hz,
        modulation_index=mod.modulation_index,
    )
    demod_cutoff = min(max(fm_est * 1.5, 20.0), mod.fs * 0.45)
    demod = demodulate_analog(
        rx_mod,
        cutoff_hz=demod_cutoff,
        freq_deviation_hz=freq_dev_hz if scheme == "FM" else None,
        method=am_method,
    )
    recovered = demod.recovered_signal if demod.recovered_signal is not None else np.zeros_like(sig.samples)
    metrics = compute_audit_metrics(tx_signal=sig.samples, rx_signal=recovered)

    # Espectro de Banda Base vs Portadora CW
    bb_spec = compute_spectrum(sig, window="hann")
    cw_sig = Signal1D(
        id="cw-analog",
        samples=ch.noisy_waveform,
        fs=mod.fs,
        ts=1.0 / mod.fs,
        duration=len(ch.noisy_waveform) / mod.fs,
        is_discrete=False,
        label=scheme,
    )
    cw_spec = compute_spectrum(cw_sig, window="hann")

    return {
        "scheme": scheme,
        "carrierHz": float(mod.carrier_hz),
        "estimatedBandwidthHz": float(mod.estimated_bandwidth_hz),
        "modulationIndex": float(mod.modulation_index or 0.0),
        "fs": float(mod.fs),
        "originalSignal": sig.samples.tolist(),
        "modulatedWaveform": ch.noisy_waveform[: min(1600, len(ch.noisy_waveform))].tolist(),
        "modulatedAudio": ch.noisy_waveform.tolist(),
        "recoveredSignal": recovered.tolist(),
        "basebandSpectrum": {
            "frequencies": bb_spec.frequencies.tolist(),
            "magnitudesDb": bb_spec.magnitudes_db.tolist(),
            "bandwidthHz": float(bb_spec.bandwidth_hz),
        },
        "carrierSpectrum": {
            "frequencies": cw_spec.frequencies.tolist(),
            "magnitudesDb": cw_spec.magnitudes_db.tolist(),
            "bandwidthHz": float(cw_spec.bandwidth_hz),
            "dominantFrequencyHz": float(cw_spec.dominant_frequency_hz),
        },
        "metrics": {
            "mse": float(metrics.mse),
            "snrDb": min(99.9, float(metrics.snr_db)),
            "pearsonCorrelation": float(metrics.pearson_correlation),
            "channelSnrDb": 99.9 if np.isinf(ch.actual_snr_db) else float(ch.actual_snr_db),
        },
    }


def run_image_scan(params: Dict[str, Any]) -> Dict[str, Any]:
    """
    Escaneo Matricial 2D y Compresión Especializada (Módulo Mariano + Core):
    Imagen -> RLE / Huffman / DCT 8x8 -> .dspbin -> SVG -> Red Mask -> Reconstrucción + PSNR.
    """
    width = int(params.get("width", 64))
    height = int(params.get("height", 64))
    bit_depth = int(params.get("bitDepth", 8))
    codec = str(params.get("codec", "rle"))
    dct_quality = min(100, max(10, int(params.get("dctQuality", 75))))
    raw_pixels = params.get("pixels")

    if raw_pixels is not None and len(raw_pixels) > 0:
        img = ImageMatrix(
            width=width,
            height=height,
            channels=4,
            pixels=np.asarray(raw_pixels, dtype=np.uint8),
            label=str(params.get("label", "Imagen Cargada")),
        )
    else:
        img = generate_test_image(width=width, height=height, pattern=params.get("pattern", "target"))

    # Aplicar cuantización de resolución si bit_depth < 8
    bits = image_to_bitstream(img, bit_depth=bit_depth)
    img_q = bitstream_to_image(bits, width=width, height=height, source_channels=3, bit_depth=bit_depth)

    if codec == "rle":
        comp = compress_rle_image(img_q)
        recon = decompress_rle_image(comp)
    elif codec == "huffman":
        comp = compress_huffman_image(img_q)
        recon = decompress_huffman_image(comp)
    elif codec == "dct-8x8":
        comp = compress_dct_image(img_q, quality=dct_quality)
        recon = decompress_dct_image(comp)
    else:
        raw_bytes = pack_bits_to_bytes(bits)
        comp = compress_rle_image(img_q)
        recon = img_q
        _ = raw_bytes

    mse, psnr = compute_image_mse_psnr(img, recon)
    red_masked, red_ratio = extract_red_dominant_mask(img)
    entropy = compute_shannon_entropy(img_q.pixels)
    dspbin = pack_dspbin(comp, modulation="BB")
    svg_str = export_svg_string(recon, pixel_scale=4)

    vec_1d = image_to_signal_vector(img)
    sig_spatial = Signal1D(
        id="img-raster",
        samples=vec_1d,
        fs=float(width),
        ts=1.0 / max(1, width),
        duration=len(vec_1d) / max(1, width),
        is_discrete=True,
        label=img.label,
    )
    spec = compute_spectrum(sig_spatial, window="hann")

    return {
        "width": width,
        "height": height,
        "originalPixels": img.pixels.tolist(),
        "reconstructedPixels": recon.pixels.tolist(),
        "redMaskPixels": red_masked.pixels.tolist(),
        "redPixelRatio": red_ratio,
        "rasterSamples": vec_1d[: min(2048, len(vec_1d))].tolist(),
        "spectrum": {
            "frequencies": spec.frequencies[: min(512, len(spec.frequencies))].tolist(),
            "magnitudesDb": spec.magnitudes_db[: min(512, len(spec.magnitudes_db))].tolist(),
            "bandwidthHz": spec.bandwidth_hz,
        },
        "metrics": {
            "codec": comp.codec.upper(),
            "bitDepthPerChannel": bit_depth,
            "totalBits": int(bits.size),
            "rawBytes": int(comp.original_bytes),
            "compressedBytes": int(comp.compressed_bytes),
            "compressionRatio": float(comp.compression_ratio),
            "savingsPercent": float(comp.savings_percent),
            "shannonEntropy": float(entropy),
            "mse": float(mse),
            "psnrDb": min(99.9, float(psnr)),
            "previewHex": bits_to_hex(bits, max_bytes=24),
            "dspbinBase64": base64.b64encode(dspbin).decode("ascii"),
            "svgString": svg_str,
        },
    }


def run_bitstream_scan(params: Dict[str, Any]) -> Dict[str, Any]:
    """
    Escaneo de Traza de Bits (BB) + Modulación Digital CW (ASK/FSK/BPSK/QPSK) + Canal AWGN + Demodulación.
    """
    source = params.get("source", "prbs")
    coding = params.get("lineCoding", "manchester")
    bit_rate_bps = float(params.get("bitRateBps", 1000.0))
    spb = int(params.get("samplesPerBit", 16))
    cw_scheme = str(params.get("cwScheme", "BPSK"))
    snr_param = params.get("snrDb", 20.0)
    snr_db = float("inf") if snr_param is None or float(snr_param) >= 60.0 else float(snr_param)

    if source == "text":
        bits = text_to_bits(str(params.get("text", "SCANNER")))
    elif source == "hex":
        bits = hex_to_bits(str(params.get("hex", "A5 5A F0 0F")))
    else:
        bits = generate_prbs(int(params.get("length", 64)), seed=int(params.get("seed", 0xACE1)))

    if len(bits) == 0:
        bits = np.array([1, 0, 1, 0], dtype=np.uint8)

    bb_mod = encode_baseband(bits, line_coding=coding, symbol_rate_baud=bit_rate_bps, samples_per_symbol=spb)
    sig_bb = Signal1D(
        id="bitstream-bb",
        samples=bb_mod.waveform,
        fs=bb_mod.fs,
        ts=1.0 / bb_mod.fs,
        duration=len(bb_mod.waveform) / bb_mod.fs,
        is_discrete=False,
        label=f"Baseband {coding}",
    )
    bb_spec = compute_spectrum(sig_bb, window="hann")

    # Modulación digital pasabanda CW + Canal AWGN + Demodulación Luis
    carrier_hz = float(params.get("carrierHz", 2000.0))
    cw_spb = max(16, spb)
    if cw_scheme == "ASK":
        cw_mod = modulate_ask(bits, carrier_hz=carrier_hz, symbol_rate_baud=bit_rate_bps, samples_per_symbol=cw_spb)
    elif cw_scheme == "FSK":
        f0 = max(300.0, carrier_hz - 500.0)
        f1 = min(bit_rate_bps * cw_spb * 0.42, carrier_hz + 500.0)
        cw_mod = modulate_fsk(bits, f0_hz=f0, f1_hz=f1, symbol_rate_baud=bit_rate_bps, samples_per_symbol=cw_spb)
    elif cw_scheme == "QPSK":
        cw_mod = modulate_qpsk(bits, carrier_hz=carrier_hz, symbol_rate_baud=bit_rate_bps, samples_per_symbol=cw_spb)
    else:
        cw_mod = modulate_bpsk(bits, carrier_hz=carrier_hz, symbol_rate_baud=bit_rate_bps, samples_per_symbol=cw_spb)

    ch = simulate_awgn_channel(cw_mod, target_snr_db=snr_db, seed=int(params.get("seed", 42)))
    rx_mod = type(cw_mod)(
        scheme=cw_mod.scheme,
        waveform=ch.noisy_waveform,
        fs=cw_mod.fs,
        carrier_hz=cw_mod.carrier_hz,
        symbol_rate_baud=cw_mod.symbol_rate_baud,
        samples_per_symbol=cw_mod.samples_per_symbol,
        estimated_bandwidth_hz=cw_mod.estimated_bandwidth_hz,
        ideal_constellation=cw_mod.ideal_constellation,
    )
    if cw_scheme == "FSK":
        f0 = max(300.0, carrier_hz - 500.0)
        f1 = min(bit_rate_bps * cw_spb * 0.42, carrier_hz + 500.0)
        demod = demodulate_digital(rx_mod, f0_hz=f0, f1_hz=f1)
    else:
        demod = demodulate_digital(rx_mod)

    audit = compute_audit_metrics(tx_bits=bits, rx_bits=demod.recovered_bits[: len(bits)])

    return {
        "bits": bits.tolist(),
        "totalBits": int(len(bits)),
        "hexPreview": bits_to_hex(bits, max_bytes=48),
        "waveform": bb_mod.waveform.tolist(),
        "fs": bb_mod.fs,
        "bitRateBps": bit_rate_bps,
        "coding": coding,
        "dcMean": float(np.mean(bb_mod.waveform)),
        "spectrum": {
            "frequencies": bb_spec.frequencies.tolist(),
            "magnitudesDb": bb_spec.magnitudes_db.tolist(),
            "bandwidthHz": bb_spec.bandwidth_hz,
            "dominantFrequencyHz": bb_spec.dominant_frequency_hz,
        },
        "cw": {
            "scheme": cw_scheme,
            "carrierHz": float(cw_mod.carrier_hz),
            "bandwidthHz": float(cw_mod.estimated_bandwidth_hz),
            "idealConstellation": [
                [float(p[0]), float(p[1])] for p in (cw_mod.ideal_constellation or [])
            ],
            "rxConstellation": [
                [float(p[0]), float(p[1])] for p in (demod.rx_constellation or [])[:300]
            ],
            "eyeTraces": demod.eye_diagram_traces or [],
            "ber": float(audit.ber),
            "bitErrors": int(audit.bit_errors),
            "recoveredBitsPreview": demod.recovered_bits[:48].tolist(),
        },
    }


def export_wav_base64(params: Dict[str, Any]) -> str:
    """Genera un archivo RIFF WAV PCM estándar en Base64 listo para descarga en navegador."""
    samples = np.asarray(params.get("samples", []), dtype=np.float64)
    fs = int(params.get("fs", 8000))
    bit_depth = int(params.get("bitDepth", 16))
    wav_data = encode_wav_bytes(samples, fs=fs, bit_depth=bit_depth)
    return base64.b64encode(wav_data).decode("ascii")


def run_cross_pipeline(params: Dict[str, Any]) -> Dict[str, Any]:
    """Ejecuta el Pipeline Cruzado Imagen -> Bit -> Audio CW -> Canal -> Demodulación -> Imagen."""
    return execute_cross_pipeline(params)


def run_core_pipeline_demo(params: Dict[str, Any]) -> Dict[str, Any]:
    """Alias retrocompatible con pruebas de Fase 1."""
    return run_audio_signal_scan(params)

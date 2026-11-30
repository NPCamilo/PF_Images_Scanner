import unittest
import numpy as np

from dsp_engine.bridge import (
    run_analog_transceiver,
    run_audio_signal_scan,
    run_bitstream_scan,
    run_cross_pipeline,
    run_image_scan,
)
from dsp_engine.compression import (
    compress_dct_image,
    compress_huffman_image,
    compress_mu_law,
    compress_rle_image,
    decompress_dct_image,
    decompress_huffman_image,
    decompress_mu_law,
    decompress_rle_image,
    pack_dspbin,
    unpack_dspbin,
)
from dsp_engine.core import generate_prbs, generate_synthetic_signal, generate_test_image
from dsp_engine.demodulation import (
    compute_audit_metrics,
    demodulate_analog,
    demodulate_digital,
    reconstruct_dac,
)
from dsp_engine.modulation import (
    modulate_am_lc,
    modulate_am_sc,
    modulate_ask,
    modulate_bpsk,
    modulate_fm,
    modulate_fsk,
    modulate_qpsk,
    simulate_awgn_channel,
)


class TestFullSystemIntegration(unittest.TestCase):
    """Pruebas de integración cruzada entre Core, Compresión, Modulación, Canal AWGN y Demodulación."""

    def test_analog_modulation_channel_demodulation_roundtrip(self):
        sig = generate_synthetic_signal("sine", amplitude=1.0, frequency_hz=100.0, duration_sec=0.1, fs=16000.0)
        for name, fn in [("AM-LC", modulate_am_lc), ("AM-SC", modulate_am_sc), ("FM", modulate_fm)]:
            mod = fn(sig, carrier_hz=2000.0, message_f_max_hz=100.0)
            ch = simulate_awgn_channel(mod, target_snr_db=float("inf"))
            dem = demodulate_analog(
                type(mod)(
                    scheme=mod.scheme,
                    waveform=ch.noisy_waveform,
                    fs=mod.fs,
                    carrier_hz=mod.carrier_hz,
                    symbol_rate_baud=mod.symbol_rate_baud,
                    samples_per_symbol=mod.samples_per_symbol,
                    estimated_bandwidth_hz=mod.estimated_bandwidth_hz,
                    modulation_index=mod.modulation_index,
                )
            )
            metrics = compute_audit_metrics(tx_signal=sig.samples, rx_signal=dem.recovered_signal)
            self.assertGreater(metrics.pearson_correlation, 0.98, msg=f"Fallo correlación en {name}")
            self.assertGreater(metrics.snr_db, 18.0, msg=f"SNR muy bajo en {name}: {metrics.snr_db}")

    def test_digital_all_schemes_zero_ber_including_qpsk(self):
        bits = generate_prbs(64, seed=0xBEEF)
        schemes = [
            ("ASK", modulate_ask(bits, carrier_hz=2000.0, symbol_rate_baud=500.0, samples_per_symbol=32)),
            ("FSK", modulate_fsk(bits, f0_hz=1000.0, f1_hz=2000.0, symbol_rate_baud=500.0, samples_per_symbol=32)),
            ("BPSK", modulate_bpsk(bits, carrier_hz=2000.0, symbol_rate_baud=500.0, samples_per_symbol=32)),
            ("QPSK", modulate_qpsk(bits, carrier_hz=2000.0, symbol_rate_baud=500.0, samples_per_symbol=32)),
        ]
        for name, mod in schemes:
            dem = demodulate_digital(mod)
            metrics = compute_audit_metrics(tx_bits=bits, rx_bits=dem.recovered_bits)
            self.assertEqual(metrics.ber, 0.0, msg=f"{name} presentó BER={metrics.ber} sin ruido")

    def test_compression_codecs_and_dac_reconstruction(self):
        img = generate_test_image(32, 32, pattern="bars")
        rle = compress_rle_image(img)
        huff = compress_huffman_image(img)
        dct = compress_dct_image(img, quality=75)

        np.testing.assert_array_equal(decompress_rle_image(rle).pixels, img.pixels)
        np.testing.assert_array_equal(decompress_huffman_image(huff).pixels, img.pixels)
        dct_out = decompress_dct_image(dct)
        self.assertEqual(dct_out.width, 32)

        raw_packet = pack_dspbin(huff, modulation="QPSK")
        unpacked = unpack_dspbin(raw_packet)
        self.assertEqual(unpacked.compressed.codec, "huffman")
        self.assertEqual(unpacked.modulation, "QPSK")

        sig = generate_synthetic_signal("sine", frequency_hz=120.0, duration_sec=0.05, fs=1000.0)
        mulaw = compress_mu_law(sig, compressed_bit_depth=8)
        sig_back = decompress_mu_law(mulaw)
        dac = reconstruct_dac(sig_back.samples, fs_in=sig.fs, fs_out=2000.0, method="sinc")
        self.assertEqual(len(dac.samples), 100)

    def test_unified_bridge_all_stations_and_qpsk_huffman(self):
        cross_qpsk = run_cross_pipeline(
            {
                "width": 16,
                "height": 16,
                "pattern": "bars",
                "codec": "huffman",
                "modulation": "QPSK",
                "snrDb": 60.0,
            }
        )
        self.assertEqual(cross_qpsk["metrics"]["ber"], 0.0)
        self.assertGreater(cross_qpsk["compression"]["dspbinBytesLength"], 40)

        cross_dct = run_cross_pipeline(
            {
                "width": 16,
                "height": 16,
                "pattern": "target",
                "codec": "dct-8x8",
                "dctQuality": 80,
                "modulation": "BPSK",
                "snrDb": 60.0,
            }
        )
        self.assertGreater(cross_dct["metrics"]["psnrDb"], 20.0)

        analog = run_analog_transceiver({"scheme": "FM", "frequencyHz": 120.0, "carrierHz": 2400.0, "fs": 16000.0})
        self.assertGreater(analog["metrics"]["pearsonCorrelation"], 0.95)

        audio = run_audio_signal_scan({"useMuLaw": True, "dacMethod": "sinc", "bitDepth": 8})
        self.assertIsNotNone(audio["muLaw"])
        self.assertEqual(audio["dac"]["method"], "SINC")

        img = run_image_scan({"codec": "dct-8x8", "width": 32, "height": 32})
        self.assertEqual(img["metrics"]["codec"], "DCT-8X8")

        bits = run_bitstream_scan({"cwScheme": "QPSK", "snrDb": 60.0})
        self.assertEqual(bits["cw"]["ber"], 0.0)


if __name__ == "__main__":
    unittest.main()

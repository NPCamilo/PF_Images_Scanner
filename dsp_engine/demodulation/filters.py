"""Filtros Butterworth en forma SOS con fase cero en NumPy puro (100% compatible con Pyodide)."""

import math
from typing import List, Tuple

import numpy as np
from numpy.typing import NDArray


def _validate_fs(fs: float) -> float:
    """Valida una frecuencia de muestreo finita y positiva."""
    value = float(fs)
    if not math.isfinite(value) or value <= 0.0:
        raise ValueError(f"Frecuencia de muestreo inválida: {fs} Hz.")
    return value


def _validate_order(order: int) -> int:
    """Valida el orden del filtro como entero positivo."""
    if isinstance(order, bool) or not isinstance(order, int) or order < 1:
        raise ValueError(f"Orden de filtro inválido: {order}. Debe ser entero >= 1.")
    return order


def _butterworth_analog_poles(order: int) -> NDArray[np.complex128]:
    """Polos del prototipo analógico Butterworth pasa-bajas normalizado (Omega_c = 1)."""
    k = np.arange(order, dtype=np.float64)
    theta = np.pi * (2.0 * k + 1.0) / (2.0 * order)
    return (-np.sin(theta) + 1j * np.cos(theta)).astype(np.complex128)


def _pair_roots_to_real_quadratics(roots: NDArray[np.complex128]) -> Tuple[List[Tuple[float, float, float]], List[float]]:
    """
    Agrupa raíces complejas conjugadas en polinomios reales de segundo orden [1, c1, c2]
    y devuelve también las raíces reales sueltas.
    """
    used = np.zeros(len(roots), dtype=bool)
    quads: List[Tuple[float, float, float]] = []
    reals: List[float] = []

    # Ordenar por magnitud decreciente de parte imaginaria para emparejar conjugados primero
    order_idx = np.argsort(-np.abs(np.imag(roots)))
    for idx in order_idx:
        if used[idx]:
            continue
        r = roots[idx]
        if abs(np.imag(r)) < 1e-9:
            used[idx] = True
            reals.append(float(np.real(r)))
        else:
            # Buscar su conjugado más cercano
            best_j = -1
            best_dist = float("inf")
            conj_r = np.conj(r)
            for j in order_idx:
                if j == idx or used[j]:
                    continue
                dist = abs(roots[j] - conj_r)
                if dist < best_dist:
                    best_dist = dist
                    best_j = int(j)
            used[idx] = True
            if best_j >= 0:
                used[best_j] = True
                r2 = roots[best_j]
                c1 = -float(np.real(r + r2))
                c2 = float(np.real(r * r2))
                quads.append((1.0, c1, c2))
            else:
                reals.append(float(np.real(r)))

    # Emparejar raíces reales de dos en dos
    while len(reals) >= 2:
        r1 = reals.pop(0)
        r2 = reals.pop(0)
        quads.append((1.0, -(r1 + r2), r1 * r2))

    return quads, reals


def _zpk_to_sos(
    zeros: NDArray[np.complex128],
    poles: NDArray[np.complex128],
    gain: float,
) -> NDArray[np.float64]:
    """Convierte ceros, polos y ganancia digitales a matriz SOS (n_sections, 6)."""
    p_quads, p_reals = _pair_roots_to_real_quadratics(poles)
    z_quads, z_reals = _pair_roots_to_real_quadratics(zeros)

    # Convertir raíces reales sobrantes en secciones de 2do orden con término z^-2 = 0
    for r in p_reals:
        p_quads.append((1.0, -r, 0.0))
    for r in z_reals:
        z_quads.append((1.0, -r, 0.0))

    while len(z_quads) < len(p_quads):
        z_quads.append((1.0, 0.0, 0.0))

    n_sec = len(p_quads)
    sos = np.zeros((n_sec, 6), dtype=np.float64)
    # Distribuir ganancia de forma estable entre secciones
    per_sec_gain = math.copysign(abs(gain) ** (1.0 / n_sec), gain) if n_sec > 0 else gain

    for i in range(n_sec):
        b0, b1, b2 = z_quads[i]
        a0, a1, a2 = p_quads[i]
        sos[i, 0] = b0 * per_sec_gain
        sos[i, 1] = b1 * per_sec_gain
        sos[i, 2] = b2 * per_sec_gain
        sos[i, 3] = a0
        sos[i, 4] = a1
        sos[i, 5] = a2

    return sos


def design_butterworth_lpf(
    cutoff_hz: float,
    fs: float,
    order: int = 4,
) -> NDArray[np.float64]:
    """Diseña un pasabajos Butterworth: H(s) = 1 / sqrt(1 + (f/fc)^(2N)) en forma SOS."""
    fs_value = _validate_fs(fs)
    cutoff = float(cutoff_hz)
    if not math.isfinite(cutoff) or not 0.0 < cutoff < fs_value / 2.0:
        raise ValueError(f"Corte inválido: {cutoff_hz} Hz. Debe estar en (0, Fs/2).")
    order_value = _validate_order(order)

    # Pre-warping para transformada bilineal s = (z - 1)/(z + 1)
    omega_c = math.tan(math.pi * cutoff / fs_value)
    p_analog = _butterworth_analog_poles(order_value) * omega_c

    # Mapeo bilineal de polos y ceros en infinito (z = -1)
    z_poles = (1.0 + p_analog) / (1.0 - p_analog)
    z_zeros = np.full(order_value, -1.0 + 0j, dtype=np.complex128)
    gain = float(np.real((omega_c ** order_value) / np.prod(1.0 - p_analog)))

    return _zpk_to_sos(z_zeros, z_poles, gain)


def design_butterworth_bpf(
    lowcut_hz: float,
    highcut_hz: float,
    fs: float,
    order: int = 4,
) -> NDArray[np.float64]:
    """Diseña un pasabanda Butterworth entre lowcut y highcut en forma SOS."""
    fs_value = _validate_fs(fs)
    low = float(lowcut_hz)
    high = float(highcut_hz)
    if not math.isfinite(low) or not math.isfinite(high):
        raise ValueError("Los cortes del pasabanda deben ser finitos.")
    if not 0.0 < low < high < fs_value / 2.0:
        raise ValueError(f"Rango inválido: {lowcut_hz}..{highcut_hz} Hz con Fs={fs_value} Hz.")
    order_value = _validate_order(order)

    w_low = math.tan(math.pi * low / fs_value)
    w_high = math.tan(math.pi * high / fs_value)
    bw = w_high - w_low
    w0_sq = w_low * w_high

    p_proto = _butterworth_analog_poles(order_value)
    bp_poles_list: List[complex] = []
    for p in p_proto:
        half_pbw = 0.5 * p * bw
        disc = np.sqrt(half_pbw ** 2 - w0_sq + 0j)
        bp_poles_list.append(half_pbw + disc)
        bp_poles_list.append(half_pbw - disc)

    p_analog = np.asarray(bp_poles_list, dtype=np.complex128)
    z_poles = (1.0 + p_analog) / (1.0 - p_analog)
    # N ceros en s=0 -> z=+1, N ceros en s=inf -> z=-1
    z_zeros = np.concatenate(
        [
            np.ones(order_value, dtype=np.complex128),
            np.full(order_value, -1.0 + 0j, dtype=np.complex128),
        ]
    )
    gain = float(np.real((bw ** order_value) / np.prod(1.0 - p_analog)))

    return _zpk_to_sos(z_zeros, z_poles, gain)


def _sosfilt_section(x: NDArray[np.float64], sec: NDArray[np.float64], zi: Tuple[float, float] = (0.0, 0.0)) -> NDArray[np.float64]:
    """Aplica una sección biquad Direct Form II Transposed."""
    b0, b1, b2, a0, a1, a2 = [float(v) for v in sec]
    if a0 != 1.0 and a0 != 0.0:
        b0 /= a0
        b1 /= a0
        b2 /= a0
        a1 /= a0
        a2 /= a0

    y = np.empty(x.size, dtype=np.float64)
    w1, w2 = zi
    x_list = x.tolist()
    y_list = [0.0] * len(x_list)
    for i, xi in enumerate(x_list):
        yi = b0 * xi + w1
        w1 = b1 * xi - a1 * yi + w2
        w2 = b2 * xi - a2 * yi
        y_list[i] = yi
    y[:] = y_list
    return y


def _sos_zi(sec: NDArray[np.float64]) -> Tuple[float, float]:
    """Estado estacionario zi para respuesta al escalón unitario (minimiza transitorio de borde)."""
    b0, b1, b2, a0, a1, a2 = [float(v) for v in sec]
    if a0 != 1.0 and a0 != 0.0:
        b0 /= a0
        b1 /= a0
        b2 /= a0
        a1 /= a0
        a2 /= a0
    denom = 1.0 + a1 + a2
    if abs(denom) < 1e-12:
        return (0.0, 0.0)
    # Solución analítica de (I - A) zi = B - b0 * A_col
    w1 = ((b1 + b2) - b0 * (a1 + a2)) / denom
    w2 = (b2 - b0 * a2) - a2 * w1 + (a2 * (w1 * 0.0))
    # Forma exacta Direct Form II Transposed:
    # w1 = (b1 - a1*b0) + w2 ; w2 = b2 - a2*b0  =>  (1 + a1 + a2)*y_ss = b0 + b1 + b2
    y_ss = (b0 + b1 + b2) / denom
    w2_exact = b2 - a2 * y_ss
    w1_exact = y_ss - b0
    return (w1_exact, w2_exact)


def _sosfilt(sos: NDArray[np.float64], x: NDArray[np.float64], use_zi: bool = False) -> NDArray[np.float64]:
    """Filtra secuencialmente a través de todas las secciones SOS."""
    y = np.asarray(x, dtype=np.float64).copy()
    if y.size == 0:
        return y
    x0 = float(y[0])
    for sec in sos:
        zi = (0.0, 0.0)
        if use_zi:
            z1, z2 = _sos_zi(sec)
            zi = (z1 * float(y[0]), z2 * float(y[0]))
        y = _sosfilt_section(y, sec, zi=zi)
    _ = x0
    return y


def apply_zero_phase_filter(
    samples: NDArray[np.float64],
    sos: NDArray[np.float64],
) -> NDArray[np.float64]:
    """Aplica filtrado SOS bidireccional (fase cero) con reflexión impar en los bordes."""
    x = np.asarray(samples, dtype=np.float64).reshape(-1)
    coefficients = np.asarray(sos, dtype=np.float64)
    if coefficients.ndim != 2 or coefficients.shape[1] != 6 or coefficients.shape[0] < 1:
        raise ValueError("Los coeficientes SOS deben tener forma (n_sections, 6).")
    if x.size == 0:
        return np.empty(0, dtype=np.float64)
    if x.size < 2:
        return _sosfilt(coefficients, x, use_zi=False)

    padlen = min(3 * (2 * coefficients.shape[0] + 1), x.size - 1)
    if padlen > 0:
        left_ext = 2.0 * x[0] - x[padlen:0:-1]
        right_ext = 2.0 * x[-1] - x[-2 : -padlen - 2 : -1]
        ext = np.concatenate([left_ext, x, right_ext])
    else:
        ext = x

    forward = _sosfilt(coefficients, ext, use_zi=True)
    backward = _sosfilt(coefficients, forward[::-1], use_zi=True)[::-1]
    if padlen > 0:
        return backward[padlen:-padlen].astype(np.float64)
    return backward.astype(np.float64)


def lowpass_filter(
    samples: NDArray[np.float64],
    cutoff_hz: float,
    fs: float,
    order: int = 4,
) -> NDArray[np.float64]:
    """Filtra x[n] con un pasabajos Butterworth de fase cero."""
    sos = design_butterworth_lpf(cutoff_hz, fs, order)
    return apply_zero_phase_filter(samples, sos)


def bandpass_filter(
    samples: NDArray[np.float64],
    lowcut_hz: float,
    highcut_hz: float,
    fs: float,
    order: int = 4,
) -> NDArray[np.float64]:
    """Filtra x[n] con un pasabanda Butterworth de fase cero."""
    sos = design_butterworth_bpf(lowcut_hz, highcut_hz, fs, order)
    return apply_zero_phase_filter(samples, sos)

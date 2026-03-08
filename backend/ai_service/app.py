from flask import Flask, request, jsonify
from flask_cors import CORS
import numpy as np

app = Flask(__name__)
CORS(app)


def linear_regression_predict(history, steps=4):
    """Simple Ordinary Least Squares linear regression."""
    n = len(history)
    X = np.arange(n, dtype=float)
    y = np.array(history, dtype=float)
    X_mean, y_mean = X.mean(), y.mean()
    denom = ((X - X_mean) ** 2).sum()
    slope = ((X - X_mean) * (y - y_mean)).sum() / denom if denom != 0 else 0
    intercept = y_mean - slope * X_mean
    future = np.arange(n, n + steps, dtype=float)
    return (slope * future + intercept).tolist()


def ewma_predict(history, steps=4, alpha=0.4):
    """Exponentially Weighted Moving Average forecast."""
    s = float(history[0])
    for v in history[1:]:
        s = alpha * v + (1 - alpha) * s
    # Trend from last points
    trend = 0
    if len(history) >= 4:
        trend = (history[-1] - history[-4]) / 3 * 0.3   # damped
    return [float(np.clip(s + trend * (i + 1), 0, 100)) for i in range(steps)]


def holt_predict(history, steps=4, alpha=0.5, beta=0.3):
    """Holt's double exponential smoothing (level + trend)."""
    if len(history) < 2:
        return [float(history[-1])] * steps if history else [0] * steps
    level = float(history[0])
    trend = float(history[1]) - float(history[0])
    for v in history[1:]:
        prev_level = level
        level = alpha * v + (1 - alpha) * (level + trend)
        trend = beta * (level - prev_level) + (1 - beta) * trend
    return [float(np.clip(level + (i + 1) * trend, 0, 100)) for i in range(steps)]


@app.route('/predict', methods=['POST'])
def predict():
    data = request.get_json(force=True)
    traffic_history = data.get('traffic_history', [])
    aqi_history     = data.get('aqi_history', [])

    n = len(traffic_history)

    # Need at least 2 points; otherwise return flat forecast
    if n < 2:
        last = float(traffic_history[-1]) if n == 1 else 0.0
        return jsonify({
            'predicted_traffic': [last] * 4,
            'model': 'flat_fallback',
            'confidence': 0.0
        })

    traffic_arr = [float(v) for v in traffic_history]

    # ── Ensemble: average of three models ────────────────────────────────────
    lm_pred   = linear_regression_predict(traffic_arr, steps=4)
    ewma_pred = ewma_predict(traffic_arr, steps=4)
    holt_pred = holt_predict(traffic_arr, steps=4)

    # Weight: Holt gets highest weight when n >= 6, else even split
    if n >= 6:
        weights = [0.25, 0.25, 0.50]   # LM, EWMA, Holt
    elif n >= 4:
        weights = [0.30, 0.35, 0.35]
    else:
        weights = [0.40, 0.30, 0.30]

    ensemble = [
        float(np.clip(
            weights[0] * lm_pred[i] + weights[1] * ewma_pred[i] + weights[2] * holt_pred[i],
            0, 100
        ))
        for i in range(4)
    ]

    # ── Simple confidence: inverse of recent variance ─────────────────────────
    recent = traffic_arr[-min(n, 5):]
    variance = float(np.var(recent)) if len(recent) > 1 else 0.0
    confidence = max(0.0, min(1.0, 1.0 - variance / 2500.0))  # normalise to [0,1]

    # ── AQI influence (if provided) ───────────────────────────────────────────
    # High AQI can slightly push predicted congestion (visibility / people avoiding roads)
    aqi_bonus = 0.0
    if aqi_history and len(aqi_history) >= 1:
        avg_aqi = float(np.mean(aqi_history[-min(len(aqi_history), 5):]))
        if avg_aqi > 200:
            aqi_bonus = -2.0   # heavy haze, fewer drivers
        elif avg_aqi > 150:
            aqi_bonus = -1.0
        elif avg_aqi < 50:
            aqi_bonus = 0.5    # clean air → more activity
        ensemble = [float(np.clip(v + aqi_bonus, 0, 100)) for v in ensemble]

    # Round to 1 dp
    ensemble = [round(v, 1) for v in ensemble]

    return jsonify({
        'predicted_traffic': ensemble,
        'model': 'ensemble_holt_ewma_lm',
        'confidence': round(confidence, 3),
        'components': {
            'linear': [round(v, 1) for v in lm_pred],
            'ewma': [round(v, 1) for v in ewma_pred],
            'holt': [round(v, 1) for v in holt_pred]
        }
    })


@app.route('/health', methods=['GET'])
def health():
    return jsonify({'status': 'ok', 'model': 'ensemble_holt_ewma_lm'})


if __name__ == '__main__':
    app.run(port=5001, debug=False)

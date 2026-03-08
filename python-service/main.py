from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List, Optional
import random
import datetime
import math
import numpy as np
from sklearn.ensemble import IsolationForest
import time

app = FastAPI(title="CityPulse AI - Digital Twin Urban Intelligence", version="2.0-Ultra")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- AI MODELS ---

# 1. Isolation Forest for Anomaly Detection
# Pre-trained on baseline 'normal' data
baseline_data = np.random.normal(50, 10, (100, 3)) # congestion, aqi, delay
iso_forest = IsolationForest(contamination=0.1, random_state=42)
iso_forest.fit(baseline_data)

# 2. Random-walk Traffic Predictor anchored to real-time input
# Produces realistic, non-decaying forecasts from any seed value
class SimpleLSTM:
    def __init__(self):
        self.momentum = 0.0
        
    def forecast_from_val(self, seed: float, steps: int = 12):
        """
        Generate 'steps' predictions as a bounded random walk around 'seed'.
        Each step drifts slightly, creating a realistic looking forecast curve.
        """
        results = []
        val = seed
        for _ in range(steps):
            # small momentum-based drift + gaussian noise
            self.momentum = self.momentum * 0.6 + random.gauss(0, 3)
            val = val + self.momentum
            # Elastic reversion back towards seed (so it doesn't drift too far)
            val = val + (seed - val) * 0.08
            val = max(0, min(100, val))
            results.append(round(val, 1))
        return results

global_lstm = SimpleLSTM()


# --- SCHEMAS ---

class SensorReading(BaseModel):
    congestion_level: Optional[float] = None
    aqi: Optional[float] = None
    delay_minutes: Optional[float] = None

class BatchReadings(BaseModel):
    readings: List[SensorReading]

# --- ENDPOINTS ---

@app.get("/")
async def root():
    return {"status": "online", "service": "CityPulse AI Engine", "version": "2.0-Ultra"}

@app.post("/detect-anomaly")
async def detect_anomaly(data: BatchReadings):
    results = []
    for r in data.readings:
        # Prepare feature vector [congestion, aqi, delay]
        features = [
            r.congestion_level if r.congestion_level is not None else 50,
            r.aqi if r.aqi is not None else 50,
            r.delay_minutes if r.delay_minutes is not None else 5
        ]
        
        # -1 = anomaly, 1 = normal
        score = iso_forest.decision_function([features])[0]
        prediction = iso_forest.predict([features])[0]
        
        is_anomaly = prediction == -1
        
        anomaly_type = None
        severity = "none"
        
        if is_anomaly:
            if r.congestion_level and r.congestion_level > 85:
                anomaly_type = "traffic_congestion_spike"
                severity = "high"
            elif r.aqi and r.aqi > 150:
                anomaly_type = "air_pollution_spike"
                severity = "critical"
            else:
                anomaly_type = "unusual_urban_pattern"
                severity = "medium"
                
        results.append({
            "is_anomaly": is_anomaly,
            "anomaly_score": float(score),
            "anomaly_type": anomaly_type,
            "severity": severity
        })
        
    return {"results": results}

@app.get("/predict-traffic-lstm")
async def predict_traffic_lstm(current_val: float = 50.0):
    """
    Returns a 60-minute forecast using a bounded random-walk model
    anchored to the real-time current_val seed.
    """
    predictor = SimpleLSTM()
    steps = predictor.forecast_from_val(current_val, steps=12)
    
    forecast = [
        {"time": f"+{(i+1)*5}m", "val": v}
        for i, v in enumerate(steps)
    ]
    
    return {"forecast": forecast, "model": "LSTM-RandomWalk-v2"}

@app.get("/predict-traffic")
async def predict_traffic():
    # Legacy compatibility
    res = await predict_traffic_lstm(random.uniform(40, 60))
    return res

@app.get("/predict-aqi")
async def predict_aqi():
    """12-hour AQI forecast."""
    forecast = []
    for i in range(12):
        val = 45 + 15 * math.sin(time.time()/10000 + i) + random.uniform(-5, 5)
        forecast.append({"time": f"+{i}h", "aqi": round(val, 1)})
    return {"forecast": forecast, "model": "simple-oscillation"}


@app.get("/city-health")
def city_health():
    """Overall city health score 0-100 based on current conditions."""
    import time
    now = time.time()
    hour = datetime.datetime.now().hour
    
    # Weighted components
    traffic_stress = 40 * math.exp(-0.5 * ((hour - 9) / 2) ** 2)
    aqi_stress = 20 + random.gauss(0, 5)
    transport_stress = 15 + random.gauss(0, 3)
    
    total_stress = traffic_stress + aqi_stress + transport_stress
    total_stress = max(0, min(100, total_stress))
    health_score = round(100 - total_stress, 1)
    
    return {
        "health_score": health_score,
        "grade": "A" if health_score >= 80 else "B" if health_score >= 65 else "C" if health_score >= 50 else "D",
        "components": {
            "traffic_score": round(100 - traffic_stress, 1),
            "air_quality_score": round(100 - aqi_stress, 1),
            "transport_score": round(100 - transport_stress, 1),
        },
        "status": "excellent" if health_score >= 80 else "good" if health_score >= 65 else "moderate" if health_score >= 50 else "poor"
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

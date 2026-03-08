/**
 * server.js  –  CityPulse backend entry point
 *
 * Background collector (every 30s):
 *   1. Fetch fresh data from all 4 APIs for the currently tracked city
 *   2. Persist the snapshot to MongoDB (CityMetric model)
 *   3. Pull recent history and request AI predictions
 *   4. Broadcast enriched payload + threshold alerts via Socket.io
 */

require('dotenv').config();
const express = require('express');
const http = require('http');
const cors = require('cors');
const axios = require('axios');
const { Server } = require('socket.io');
const connectDB = require('./config/db');

connectDB();

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*', methods: ['GET', 'POST'] } });

app.use(cors());
app.use(express.json());

// ── REST routes ───────────────────────────────────────────────────────────────
app.use('/api/sensors', require('./routes/sensors'));
app.use('/api/data', require('./routes/data'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api', require('./routes/cityRoutes'));   // all 6 city endpoints
app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));

// Convenience alias
const cityCtrl = require('./controllers/cityController');
app.get('/api/city-data', cityCtrl.getCityDashboard);

// ── Internal services ─────────────────────────────────────────────────────────
const { getCityData } = require('./services/cityDataService');
const CityMetric = require('./models/CityMetric');
const AI_URL = 'http://localhost:5001/predict';

// In-memory slot for the last fully-enriched broadcast payload
let latestCity = null;   // { city, lat, lon, ...metrics, predicted_traffic }

app.use((req, res, next) => { req.io = io; next(); });

// ── Socket.io ─────────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
    console.log(`[Socket] Connected: ${socket.id}`);

    // Push last snapshot immediately so the client doesn't wait 30s
    if (latestCity) socket.emit('real_data_snapshot', latestCity);

    // City change via WebSocket (from CityContext)
    socket.on('set_location', async ({ lat, lng, cityName }) => {
        try {
            const data = await getCityData(cityName || null, lat, lng);
            // Persist
            await new CityMetric({
                city: data.city,
                aqi: data.aqi,
                pm25: data.pm25,
                pm10: data.pm10,
                no2: data.no2,
                traffic_congestion: data.traffic_congestion,
                traffic_speed: data.traffic_speed,
                free_flow_speed: data.free_flow_speed,
                vehicle_density: data.vehicle_density,
                energy_consumption: data.energy_consumption,
                transit_delay: data.transit_delay,
                temperature: data.temperature,
                humidity: data.humidity,
                api_sources: data.api_health
            }).save();
            latestCity = data;
            io.emit('real_data_snapshot', data);
        } catch (e) {
            console.error('[Socket set_location]', e.message);
        }
    });

    socket.on('disconnect', () => console.log(`[Socket] Disconnected: ${socket.id}`));
});

// ── 30-second background data collector ──────────────────────────────────────
setInterval(async () => {
    if (!latestCity?.city) return;

    try {
        // ── 1. Fresh API fetch ──────────────────────────────────────────────
        const data = await getCityData(latestCity.city);
        latestCity = data;

        // ── 2. Persist to MongoDB (only non-null values go in) ─────────────
        await new CityMetric({
            city: data.city,
            aqi: data.aqi,
            pm25: data.pm25,
            pm10: data.pm10,
            no2: data.no2,
            traffic_congestion: data.traffic_congestion,
            traffic_speed: data.traffic_speed,
            free_flow_speed: data.free_flow_speed,
            vehicle_density: data.vehicle_density,
            energy_consumption: data.energy_consumption,
            transit_delay: data.transit_delay,
            temperature: data.temperature,
            humidity: data.humidity,
            api_sources: data.api_health
            // Note: We don't necessarily need to persist routing and computed risk metrics into the raw history metric table
            // unless requested. We'll simply let them pass through to the frontend via sockets.
        }).save();

        // ── 3. Pull recent history for AI predictions ───────────────────────
        const history = await CityMetric
            .find({ city: new RegExp(`^${data.city}$`, 'i') })
            .sort({ timestamp: -1 })
            .limit(20)
            .lean();
        const sorted = history.reverse();

        const trafficArr = sorted.map(r => r.traffic_congestion).filter(v => v !== null);
        const aqiArr = sorted.map(r => r.aqi).filter(v => v !== null);

        // ── 4. AI Predictions ──────────────────────────────────────────────
        let predictedTraffic = [];
        let predModel = 'unavailable';
        if (trafficArr.length >= 2) {
            try {
                const predRes = await axios.post(AI_URL,
                    { traffic_history: trafficArr, aqi_history: aqiArr },
                    { timeout: 5000 }
                );
                predictedTraffic = predRes.data.predicted_traffic || [];
                predModel = predRes.data.model || 'ml';
            } catch { /* AI offline; no predictions this cycle */ }
        }

        // ── 5. Broadcast enriched payload ──────────────────────────────────
        const payload = {
            ...data,
            predicted_traffic: predictedTraffic,
            prediction_model: predModel,
            broadcastAt: Date.now()
        };
        io.emit('real_data_snapshot', payload);

        console.log(
            `[30s] ${data.city} | AQI=${data.aqi ?? 'N/A'} | ` +
            `Cong=${data.traffic_congestion ?? 'N/A'}% | ` +
            `Temp=${data.temperature ?? 'N/A'}°C | ` +
            `Preds=[${predictedTraffic.map(v => v.toFixed(1)).join(', ')}]`
        );

        // ── 6. Threshold alerts ────────────────────────────────────────────
        if (data.aqi !== null && data.aqi > 150) {
            io.emit('new_alert', {
                alert_type: 'hazardous_air_quality',
                severity: 'critical',
                sensor_id: 'AIR-001',
                value: data.aqi,
                source: 'waqi_threshold',
                message: `⚠ Hazardous Air Quality (AQI ${Math.round(data.aqi)}) in ${data.city}.`,
                timestamp: new Date()
            });
        }
        if (data.pm25 !== null && data.pm25 > 75) {
            io.emit('new_alert', {
                alert_type: 'critical_pollution_level',
                severity: 'critical',
                sensor_id: 'AIR-002',
                value: data.pm25,
                source: 'openweather_threshold',
                message: `🏭 Critical PM2.5 (${data.pm25.toFixed(1)} µg/m³) in ${data.city}.`,
                timestamp: new Date()
            });
        }
        if (data.traffic_congestion !== null && data.traffic_congestion > 80) {
            io.emit('new_alert', {
                alert_type: 'severe_traffic_congestion',
                severity: 'high',
                sensor_id: 'TRF-001',
                value: data.traffic_congestion,
                source: 'tomtom_threshold',
                message: `🚦 Severe congestion (${Math.round(data.traffic_congestion)}%) in ${data.city}.`,
                timestamp: new Date()
            });

            // AI Traffic Anomaly Detection (Rule: traffic > 200% of rolling average)
            if (trafficArr.length > 0) {
                const recentHistory = trafficArr.slice(0, 10); // Last ~5 mins
                const rollingAvg = recentHistory.reduce((a, b) => a + b, 0) / recentHistory.length;
                if (rollingAvg > 5 && data.traffic_congestion > (rollingAvg * 3)) { // 3x = +200%
                    io.emit('new_alert', {
                        alert_type: 'traffic_anomaly',
                        severity: 'critical',
                        sensor_id: 'AI-ANOMALY-001',
                        value: data.traffic_congestion,
                        source: 'ai_anomaly_detection',
                        message: `🚨 Traffic anomaly detected in Center City, ${data.city}. Congestion spike (+200% avg).`,
                        timestamp: new Date()
                    });
                }
            }
        }
        if (predictedTraffic.length > 0) {
            const maxPred = Math.max(...predictedTraffic);
            if (maxPred > 80) {
                io.emit('new_alert', {
                    alert_type: 'predictive_traffic_congestion',
                    severity: 'high',
                    sensor_id: 'AI-PREDICT-001',
                    value: maxPred,
                    source: 'ai_prediction',
                    message: `🤖 AI forecasts congestion ${maxPred.toFixed(1)}% within 12 min in ${data.city}.`,
                    timestamp: new Date()
                });
            }
        }

    } catch (err) {
        console.error('[30s Collector Error]', err.message);
    }

}, 30000);

const PORT = process.env.PORT || 5055;
server.listen(PORT, () => {
    console.log(`[CityPulse] 🚀 Backend on port ${PORT}`);
    console.log(`[CityPulse] 🤖 AI service → ${AI_URL}`);
    console.log(`[CityPulse] 📦 History DB → CityMetric collection`);
});

/**
 * cityController.js
 *
 * Implements five REST endpoints:
 *   GET  /api/city-coordinates      – Geocode city → lat/lon
 *   GET  /api/real-time-data        – Single live fetch (not cached)
 *   POST /api/store-historical-data – Persist a metric record
 *   POST /api/predict-traffic       – Proxy to Python AI service
 *   GET  /api/city-dashboard        – Aggregated snapshot + DB history
 *
 * Plus the new history endpoint (registered in cityRoutes):
 *   GET  /api/history?city=         – Return time-series from MongoDB only
 */

const axios = require('axios');
const CityMetric = require('../models/CityMetric');
const { getCityData, geocodeCity } = require('../services/cityDataService');

const AI_SERVICE = 'http://localhost:5001/predict';
const HISTORY_LIMIT = 120;   // max rows returned by /api/history
const DASHBOARD_WINDOW = 48;    // chart points shown in /api/city-dashboard

// ── Helper: null → "Data unavailable" string (for JSON strings) ───────────────
// NOTE: keep numeric fields as null in JSON so the frontend can choose how to render
function nn(v) { return v !== null && v !== undefined ? v : null; }

// ── 1. GET /api/city-coordinates ─────────────────────────────────────────────
exports.getCityCoordinates = async (req, res) => {
    const { city } = req.query;
    if (!city) return res.status(400).json({ error: 'city query param required' });
    try {
        const coords = await geocodeCity(city);
        return res.json({ city: coords.name, lat: coords.lat, lon: coords.lon });
    } catch (e) {
        return res.status(404).json({ error: e.message });
    }
};

// ── 2. GET /api/real-time-data ────────────────────────────────────────────────
exports.getRealTimeData = async (req, res) => {
    const { lat, lon } = req.query;
    if (!lat || !lon) return res.status(400).json({ error: 'lat and lon required' });
    try {
        const data = await getCityData(null, parseFloat(lat), parseFloat(lon));
        return res.json(data);
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
};

// ── 3. POST /api/store-historical-data ───────────────────────────────────────
exports.storeHistoricalData = async (req, res) => {
    const body = req.body;
    if (!body?.city) return res.status(400).json({ error: 'city field required' });
    try {
        const record = new CityMetric({
            city: body.city,
            aqi: nn(body.aqi),
            pm25: nn(body.pm25),
            pm10: nn(body.pm10),
            no2: nn(body.no2),
            traffic_congestion: nn(body.traffic_congestion),
            traffic_speed: nn(body.traffic_speed),
            free_flow_speed: nn(body.free_flow_speed),
            vehicle_density: nn(body.vehicle_density),
            energy_consumption: nn(body.energy_consumption),
            transit_delay: nn(body.transit_delay),
            temperature: nn(body.temperature),
            humidity: nn(body.humidity),
            api_sources: body.api_health || {}
        });
        await record.save();
        return res.status(201).json({ saved: true, id: record._id });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
};

// ── 4. POST /api/predict-traffic ─────────────────────────────────────────────
exports.predictTraffic = async (req, res) => {
    const { traffic_history, aqi_history } = req.body || {};
    if (!Array.isArray(traffic_history) || traffic_history.length < 2)
        return res.status(400).json({ error: 'traffic_history array with ≥2 values required' });
    try {
        const resp = await axios.post(AI_SERVICE,
            { traffic_history, aqi_history: aqi_history || [] },
            { timeout: 6000 }
        );
        return res.json(resp.data);
    } catch (e) {
        return res.status(502).json({ error: 'AI service unavailable', detail: e.message });
    }
};

// ── 5. GET /api/history?city=CITY&limit=N ────────────────────────────────────
// Returns ONLY real rows stored in MongoDB — never generates fake data.
exports.getHistory = async (req, res) => {
    const { city, limit } = req.query;
    if (!city) return res.status(400).json({ error: 'city query param required' });

    const maxRows = Math.min(parseInt(limit, 10) || HISTORY_LIMIT, HISTORY_LIMIT);
    try {
        const rows = await CityMetric
            .find({ city: new RegExp(`^${city.trim()}$`, 'i') })
            .sort({ timestamp: -1 })
            .limit(maxRows)
            .lean();

        const sorted = rows.reverse();   // chronological order for charts

        return res.json({
            city,
            count: sorted.length,
            timestamps: sorted.map(r => r.timestamp),
            traffic: sorted.map(r => r.traffic_congestion),
            aqi: sorted.map(r => r.aqi),
            pm25: sorted.map(r => r.pm25),
            pm10: sorted.map(r => r.pm10),
            no2: sorted.map(r => r.no2),
            temperature: sorted.map(r => r.temperature),
            humidity: sorted.map(r => r.humidity),
            vehicle_density: sorted.map(r => r.vehicle_density),
            energy_consumption: sorted.map(r => r.energy_consumption),
            transit_delay: sorted.map(r => r.transit_delay)
        });
    } catch (e) {
        return res.status(500).json({ error: e.message });
    }
};

// ── 6. GET /api/city-dashboard?city=CITY ─────────────────────────────────────
// Fetches live data, persists to DB, pulls recent history, requests AI prediction.
exports.getCityDashboard = async (req, res) => {
    const { city } = req.query;
    if (!city) return res.status(400).json({ error: 'city query param required' });

    try {
        // Step A – Live fetch from all APIs
        const live = await getCityData(city);

        // Step B – Persist this snapshot (only real values)
        const record = new CityMetric({
            city: live.city,
            aqi: live.aqi,
            pm25: live.pm25,
            pm10: live.pm10,
            no2: live.no2,
            traffic_congestion: live.traffic_congestion,
            traffic_speed: live.traffic_speed,
            free_flow_speed: live.free_flow_speed,
            vehicle_density: live.vehicle_density,
            energy_consumption: live.energy_consumption,
            transit_delay: live.transit_delay,
            temperature: live.temperature,
            humidity: live.humidity,
            api_sources: live.api_health
        });
        await record.save();

        // Step C – Pull recent history from DB (only real stored records)
        const history = await CityMetric
            .find({ city: new RegExp(`^${live.city}$`, 'i') })
            .sort({ timestamp: -1 })
            .limit(DASHBOARD_WINDOW)
            .lean();

        const sorted = history.reverse();   // chronological

        // Step D – AI Traffic Prediction & Health Check
        let predictions = { traffic_next: [], model: 'unavailable', confidence: 0, status: 'Offline' };
        const trafficHistory = sorted.map(r => r.traffic_congestion).filter(v => v !== null);
        const aqiHistory = sorted.map(r => r.aqi).filter(v => v !== null);

        try {
            // Check health of AI Service
            const healthRes = await axios.get(AI_SERVICE.replace('/predict', '/health'), { timeout: 2000 });
            if (healthRes.data?.status === 'ok') {
                predictions.status = 'Active';
                predictions.model = healthRes.data.model || 'ml';
            }
        } catch { /* AI offline */ }

        if (predictions.status === 'Active' && trafficHistory.length >= 2) {
            try {
                const predRes = await axios.post(AI_SERVICE,
                    { traffic_history: trafficHistory, aqi_history: aqiHistory },
                    { timeout: 5000 }
                );
                predictions.traffic_next = predRes.data.predicted_traffic || [];
                predictions.model = predRes.data.model || predictions.model;
                predictions.confidence = predRes.data.confidence || 0;
            } catch { /* Prediction failed, status is still Active but no data */ }
        }

        // Step E – Build response
        return res.json({
            city: live.city,
            country: live.country,
            coordinates: { lat: live.lat, lon: live.lon },
            timestamp: live.timestamp,
            api_health: live.api_health,
            predictions,
            metrics: {
                aqi: live.aqi,
                pm25: live.pm25,
                pm10: live.pm10,
                no2: live.no2,
                traffic_congestion: live.traffic_congestion,
                vehicle_density: live.vehicle_density,
                energy_consumption: live.energy_consumption,
                transit_delay: live.transit_delay,
                temperature: live.temperature,
                humidity: live.humidity,
                fastest_route: live.fastest_route,
                travel_time: live.travel_time,
                traffic_delay: live.traffic_delay,
                co2_emission: live.co2_emission,
                co2_emission_msg: live.co2_emission_msg
            },
            charts: {
                timestamps: sorted.map(r => new Date(r.timestamp).getTime()),
                traffic_history: sorted.map(r => r.traffic_congestion),
                pollution_history: sorted.map(r => r.aqi),
                pm25_history: sorted.map(r => r.pm25),
                pm10_history: sorted.map(r => r.pm10),
                vehicle_density_history: sorted.map(r => r.vehicle_density),
                temperature_history: sorted.map(r => r.temperature),
                humidity_history: sorted.map(r => r.humidity),
                energy_history: sorted.map(r => r.energy_consumption),
                transit_delay_history: sorted.map(r => r.transit_delay)
            }
        });

    } catch (e) {
        console.error('[getCityDashboard]', e.message);
        return res.status(500).json({ error: e.message });
    }
};

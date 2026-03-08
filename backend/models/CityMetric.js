const mongoose = require('mongoose');

const MetricSchema = new mongoose.Schema({
    city: { type: String, required: true, index: true },
    aqi: { type: Number, default: null },
    pm25: { type: Number, default: null },
    pm10: { type: Number, default: null },
    no2: { type: Number, default: null },
    traffic_congestion: { type: Number, default: null },
    traffic_speed: { type: Number, default: null },
    free_flow_speed: { type: Number, default: null },
    vehicle_density: { type: Number, default: null },
    energy_consumption: { type: Number, default: null },
    transit_delay: { type: Number, default: null },
    temperature: { type: Number, default: null },
    humidity: { type: Number, default: null },
    fastest_route: { type: String, default: null },
    travel_time: { type: Number, default: null },
    traffic_delay: { type: Number, default: null },
    // Track which APIs succeeded so the frontend can show per-field status
    api_sources: { type: Object, default: {} },
    timestamp: { type: Date, default: Date.now, index: true }
});

// Compound index for efficient city + time queries
MetricSchema.index({ city: 1, timestamp: -1 });

module.exports = mongoose.model('CityMetric', MetricSchema);

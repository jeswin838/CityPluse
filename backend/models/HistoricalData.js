const mongoose = require('mongoose');

const HistoricalDataSchema = new mongoose.Schema({
    city: { type: String, required: true, index: true },
    traffic_congestion: { type: Number, default: 0 },
    aqi: { type: Number, default: 0 },
    pm25: { type: Number, default: 0 },
    vehicle_density: { type: Number, default: 0 },
    energy_consumption: { type: Number, default: 300 },
    transit_delay: { type: Number, default: 0 },
    timestamp: { type: Date, default: Date.now, index: true }
});

module.exports = mongoose.model('HistoricalData', HistoricalDataSchema);

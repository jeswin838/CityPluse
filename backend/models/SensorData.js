const mongoose = require('mongoose');

const sensorDataSchema = new mongoose.Schema({
    sensor_id: { type: String, required: true, index: true },
    sensor_type: { type: String, index: true },
    timestamp: { type: Date, default: Date.now, index: true },
    location_lat: Number,
    location_lng: Number,

    // Traffic sensor
    traffic_flow: {
        vehicle_count: Number,
        congestion_level: Number
    },

    // Air quality sensor
    air_quality: {
        aqi: Number,
        pm2_5: Number,
        pm10: Number
    },

    // Public transport sensor
    transport_usage: {
        passenger_count: Number,
        delay_minutes: Number
    },

    // Energy sensor
    energy_usage: {
        consumption_mw: Number,
        grid_stability: Number,
        renewable_percentage: Number
    },

    // Environment sensor
    environment_metrics: {
        pm2_5: Number,
        co2_level: Number,
        noise_db: Number,
        temp: Number,
        humidity: Number
    }
}, { strict: false }); // strict:false allows future fields without schema changes

module.exports = mongoose.model('SensorData', sensorDataSchema);

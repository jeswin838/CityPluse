const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
    alert_type: {
        type: String,
        required: true,
        enum: ['traffic_congestion_spike', 'air_pollution_spike', 'abnormal_transport_delay', 'unusual_sensor_pattern']
    },
    sensor_id: {
        type: String,
        required: true,
        index: true
    },
    severity: {
        type: String,
        enum: ['low', 'medium', 'high', 'critical'],
        default: 'medium'
    },
    timestamp: {
        type: Date,
        default: Date.now,
        index: true
    },
    resolved: {
        type: Boolean,
        default: false
    },
    source: {
        type: String,
        enum: ['threshold', 'ai_detection'],
        default: 'threshold'
    }
});

module.exports = mongoose.model('Alert', alertSchema);

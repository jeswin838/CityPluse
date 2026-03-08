const mongoose = require('mongoose');

const sensorSchema = new mongoose.Schema({
    sensor_id: {
        type: String,
        required: true,
        unique: true
    },
    sensor_type: {
        type: String,
        required: true,
        enum: ['traffic', 'air_quality', 'transport', 'energy', 'environment']
    },
    location_lat: {
        type: Number,
        required: true
    },
    location_lng: {
        type: Number,
        required: true
    },
    status: {
        type: String,
        enum: ['active', 'inactive', 'maintenance'],
        default: 'active'
    }
}, { timestamps: true });

module.exports = mongoose.model('Sensor', sensorSchema);

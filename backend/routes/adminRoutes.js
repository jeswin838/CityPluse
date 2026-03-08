const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Sensor = require('../models/Sensor');
// Re-using alerts since alerts are fetched live via socket. Let's just create a generic fetch if needed, 
// or the frontend will use its live alerts state.
const { verifyToken, checkAdminRole } = require('../middleware/authMiddleware');

// Get all users
router.get('/users', verifyToken, checkAdminRole, async (req, res) => {
    try {
        const users = await User.find().select('-password');
        res.json(users);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Delete user
router.delete('/users/:id', verifyToken, checkAdminRole, async (req, res) => {
    try {
        if (req.user.id === req.params.id) {
            return res.status(400).json({ error: "Self-deletion is not permitted" });
        }
        await User.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: "User removed from system" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update user role
router.patch('/users/:id/role', verifyToken, checkAdminRole, async (req, res) => {
    try {
        const { role } = req.body;
        if (!['user', 'operator', 'admin'].includes(role)) {
            return res.status(400).json({ error: "Invalid role assigned" });
        }
        // Protect self-role-demoting
        if (req.user.id === req.params.id && role !== 'admin') {
            return res.status(400).json({ error: "Administrative lockout prevention: cannot demote self" });
        }
        const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-password');
        res.json(user);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get all sensors
router.get('/sensors', verifyToken, checkAdminRole, async (req, res) => {
    try {
        const sensors = await Sensor.find();
        res.json(sensors);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Update sensor status
router.patch('/sensors/:id', verifyToken, checkAdminRole, async (req, res) => {
    try {
        const { status } = req.body;
        // Validate status enum
        if (!['active', 'inactive', 'maintenance'].includes(status)) {
            return res.status(400).json({ error: "Invalid status" });
        }
        const sensor = await Sensor.findByIdAndUpdate(req.params.id, { status }, { new: true });
        res.json(sensor);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Create new sensor
router.post('/sensors', verifyToken, checkAdminRole, async (req, res) => {
    try {
        const { sensor_id, sensor_type, location_lat, location_lng, status } = req.body;
        if (!sensor_id || !sensor_type || !location_lat || !location_lng) {
            return res.status(400).json({ error: "Missing required fields" });
        }

        const newSensor = new Sensor({
            sensor_id,
            sensor_type,
            location_lat,
            location_lng,
            status: status || 'active'
        });

        await newSensor.save();
        res.status(201).json(newSensor);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;

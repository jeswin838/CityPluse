const Alert = require('../models/Alert');

exports.getAlerts = async (req, res) => {
    try {
        const alerts = await Alert.find().sort({ timestamp: -1 }).limit(50);
        res.json(alerts);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.createAlert = async (req, res) => {
    const alert = new Alert(req.body);
    try {
        const newAlert = await alert.save();
        if (req.io) {
            req.io.emit('new_alert', newAlert);
        }
        res.status(201).json(newAlert);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

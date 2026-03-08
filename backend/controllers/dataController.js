const SensorData = require('../models/SensorData');

exports.getData = async (req, res) => {
    try {
        // Basic limit for fetch, optional query params can be added later
        const data = await SensorData.find().sort({ timestamp: -1 }).limit(100);
        res.json(data);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.createData = async (req, res) => {
    const data = new SensorData(req.body);
    try {
        const newData = await data.save();

        // If request injected socket.io (app.use), emit event
        if (req.io) {
            req.io.emit('sensor_update', newData);
        }

        res.status(201).json(newData);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

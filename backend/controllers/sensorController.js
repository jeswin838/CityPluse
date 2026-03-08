const Sensor = require('../models/Sensor');

exports.getSensors = async (req, res) => {
    try {
        const sensors = await Sensor.find();
        res.json(sensors);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

exports.createSensor = async (req, res) => {
    const sensor = new Sensor(req.body);
    try {
        const newSensor = await sensor.save();
        res.status(201).json(newSensor);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

exports.updateSensor = async (req, res) => {
    try {
        const sensor = await Sensor.findOneAndUpdate(
            { sensor_id: req.params.id },
            req.body,
            { new: true }
        );
        if (!sensor) return res.status(404).json({ message: 'Sensor not found' });
        res.json(sensor);
    } catch (error) {
        res.status(400).json({ message: error.message });
    }
};

exports.deleteSensor = async (req, res) => {
    try {
        const sensor = await Sensor.findOneAndDelete({ sensor_id: req.params.id });
        if (!sensor) return res.status(404).json({ message: 'Sensor not found' });
        res.json({ message: 'Sensor deleted' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

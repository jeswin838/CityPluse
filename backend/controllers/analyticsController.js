const SensorData = require('../models/SensorData');

exports.getHourlyAnalytics = async (req, res) => {
    try {
        // Basic aggregation: group by hour and get average congestion for traffic
        const analytics = await SensorData.aggregate([
            // Only get traffic data
            { $match: { "traffic_flow": { $exists: true } } },
            {
                $group: {
                    _id: { $hour: "$timestamp" },
                    avgCongestion: { $avg: "$traffic_flow.congestion_level" },
                    count: { $sum: 1 }
                }
            },
            { $sort: { "_id": 1 } }
        ]);
        res.json(analytics);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
};

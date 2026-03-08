const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/cityController');

router.get('/city-coordinates', ctrl.getCityCoordinates);
router.get('/real-time-data', ctrl.getRealTimeData);
router.post('/store-historical-data', ctrl.storeHistoricalData);
router.post('/predict-traffic', ctrl.predictTraffic);
router.get('/city-dashboard', ctrl.getCityDashboard);
router.get('/history', ctrl.getHistory);      // ← new endpoint

module.exports = router;

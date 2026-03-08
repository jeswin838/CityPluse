import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext();
export const useSocket = () => useContext(SocketContext);

const BACKEND = 'http://localhost:5055';

// ── Threshold alert rules ─────────────────────────────────────────────────────
// Evaluate a snapshot and return any violations as alert objects.
// Called both from the WebSocket handler AND from CityContext after REST fetch.
export function deriveAlertsFromSnapshot(snap) {
    if (!snap) return [];
    const now = new Date();
    const city = snap.city || '—';
    const alerts = [];

    if (snap.aqi > 150) {
        alerts.push({
            alert_type: 'hazardous_air_quality',
            severity: 'critical',
            sensor_id: 'AIR-001',
            value: snap.aqi,
            source: 'waqi_threshold',
            message: `⚠ Hazardous Air Quality (AQI ${Math.round(snap.aqi)}) detected in ${city}.`,
            timestamp: now
        });
    }
    if (snap.pm25 > 75) {
        alerts.push({
            alert_type: 'critical_pollution_level',
            severity: 'critical',
            sensor_id: 'AIR-002',
            value: snap.pm25,
            source: 'openweather_threshold',
            message: `🏭 Critical PM2.5 (${snap.pm25.toFixed(1)} µg/m³) in ${city}.`,
            timestamp: now
        });
    }
    if (snap.traffic_congestion > 80) {
        alerts.push({
            alert_type: 'severe_traffic_congestion',
            severity: 'high',
            sensor_id: 'TRF-001',
            value: snap.traffic_congestion,
            source: 'tomtom_threshold',
            message: `🚦 Severe traffic congestion (${Math.round(snap.traffic_congestion)}%) in ${city}.`,
            timestamp: now
        });
    }
    if (snap.predicted_traffic?.length > 0) {
        const maxPred = Math.max(...snap.predicted_traffic);
        if (maxPred > 80) {
            alerts.push({
                alert_type: 'predictive_traffic_congestion',
                severity: 'high',
                sensor_id: 'AI-PREDICT-001',
                value: maxPred,
                source: 'ai_prediction',
                message: `🤖 AI forecasts congestion reaching ${maxPred.toFixed(1)}% within 12 min in ${city}.`,
                timestamp: now
            });
        }
    }
    return alerts;
}

// ── Deduplicated merge (same alert_type within 90s = skip) ───────────────────
function mergeAlerts(existing, incoming) {
    let merged = [...existing];
    for (const alert of incoming) {
        const alreadyRecent = merged.some(a =>
            a.alert_type === alert.alert_type &&
            (Date.now() - new Date(a.timestamp || 0).getTime()) < 90000
        );
        if (!alreadyRecent) merged = [alert, ...merged];
    }
    return merged.slice(0, 50);
}

export const SocketProvider = ({ children }) => {
    const [socket, setSocket] = useState(null);
    const [liveData, setLiveData] = useState([]);
    const [liveAlerts, setLiveAlerts] = useState([]);
    const [connected, setConnected] = useState(false);
    const [realCityData, setRealCityData] = useState(null);

    // Exposed so CityContext can push alerts derived from REST snapshots
    const pushAlerts = useCallback((alertsArray) => {
        if (!alertsArray?.length) return;
        setLiveAlerts(prev => mergeAlerts(prev, alertsArray));
    }, []);

    // Exposed so CityContext can clear alerts when city changes
    const clearAlerts = useCallback(() => {
        setLiveAlerts([]);
    }, []);

    useEffect(() => {
        // Initial sensor history
        fetch(`${BACKEND}/api/data?limit=50`)
            .then(res => res.json())
            .then(data => { if (Array.isArray(data)) setLiveData(data); })
            .catch(console.warn);

        // WebSocket
        const sock = io(BACKEND, { transports: ['websocket', 'polling'] });
        setSocket(sock);

        sock.on('connect', () => { setConnected(true); console.log('[CityPulse] WS connected'); });
        sock.on('disconnect', () => setConnected(false));

        sock.on('sensor_update', (data) => {
            setLiveData(prev => [data, ...prev].slice(0, 100));
        });

        // Backend threshold alerts (from 30s broadcast)
        sock.on('new_alert', (alert) => {
            setLiveAlerts(prev => mergeAlerts(prev, [alert]));
        });

        // Backend 30s snapshot → immediate threshold evaluation
        sock.on('real_data_snapshot', (snap) => {
            setRealCityData(snap);
            const derived = deriveAlertsFromSnapshot(snap);
            if (derived.length > 0) {
                setLiveAlerts(prev => mergeAlerts(prev, derived));
            }
        });

        // City change signal from backend
        sock.on('location_changed', ({ cityName }) => {
            setLiveData([]);
            setLiveAlerts([]);
            setRealCityData(null);
            console.log(`[CityPulse] City → ${cityName}`);
        });

        return () => sock.disconnect();
    }, []);

    return (
        <SocketContext.Provider value={{
            socket,
            liveData,
            liveAlerts,
            connected,
            realCityData,
            pushAlerts,
            clearAlerts
        }}>
            {children}
        </SocketContext.Provider>
    );
};

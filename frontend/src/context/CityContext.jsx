/**
 * CityContext.jsx
 *
 * Data sources:
 *   • /api/city-dashboard?city=  → live snapshot + AI predictions
 *     (also saves snapshot to MongoDB and returns last 48 DB records as charts)
 *   • /api/history?city=         → historical chart data from DB (30s polling)
 *
 * Rules:
 *   • cityHistory entries only come from real API readings stored in MongoDB.
 *   • Null values from the API remain null in state so the UI can show
 *     "Data unavailable" instead of rendering fake zeros.
 *   • No synthetic points are ever generated.
 */
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useSocket, deriveAlertsFromSnapshot } from './SocketContext';

const CityContext = createContext();
export const useCity = () => useContext(CityContext);

const BACKEND = 'http://localhost:5055';

export const CityProvider = ({ children }) => {
    const { socket, pushAlerts, clearAlerts, liveAlerts } = useSocket();

    const [city, setCity] = useState(null);
    const [locating, setLocating] = useState(false);
    const [locationError, setLocationError] = useState(null);

    // Current live metrics (nulls preserved — not replaced with 0)
    const [citySnapshot, setCitySnapshot] = useState(null);
    // Array of {timestamp, metric fields...} rows from DB — no fabricated rows
    const [cityHistory, setCityHistory] = useState([]);
    const [snapshotLoading, setSnapshotLoading] = useState(false);
    const [apiHealth, setApiHealth] = useState({ waqi: 'offline', openweather: 'offline', tomtom: 'offline', weather: 'offline' });
    const [predictionMeta, setPredictionMeta] = useState({ model: 'unavailable', confidence: 0 });

    const socketRef = useRef(socket);
    useEffect(() => { socketRef.current = socket; }, [socket]);

    // ── Helper: emit set_location to backend ────────────────────────────────
    const emitLocation = useCallback((c) => {
        if (socketRef.current && c) {
            socketRef.current.emit('set_location', { lat: c.lat, lng: c.lon, cityName: c.name });
        }
    }, []);

    // ── Fetch historical chart data from DB only ─────────────────────────────
    // Returns rows in chronological order with all null values preserved.
    const fetchHistory = useCallback(async (cityName) => {
        if (!cityName) return;
        try {
            const res = await fetch(`${BACKEND}/api/history?city=${encodeURIComponent(cityName)}&limit=120`);
            if (!res.ok) return;
            const data = await res.json();
            if (!data.timestamps?.length) return;   // no DB records yet — keep whatever we have

            const rows = data.timestamps.map((ts, i) => ({
                timestamp: ts,
                aqi: data.aqi?.[i] ?? null,
                pm25: data.pm25?.[i] ?? null,
                pm10: data.pm10?.[i] ?? null,
                no2: data.no2?.[i] ?? null,
                traffic_congestion: data.traffic?.[i] ?? null,
                vehicle_density: data.vehicle_density?.[i] ?? null,
                energy_consumption: data.energy_consumption?.[i] ?? null,
                transit_delay: data.transit_delay?.[i] ?? null,
                temperature: data.temperature?.[i] ?? null,
                humidity: data.humidity?.[i] ?? null,
                co2_emission: data.vehicle_density?.[i] != null ? Math.round(data.vehicle_density[i] * 0.12) : null,
                // Keep legacy alias so Dashboard & Analytics don't break
                vehicles_estimate: data.vehicle_density?.[i] ?? null
            }));
            setCityHistory(rows);
        } catch (e) {
            console.warn('[CityContext] fetchHistory failed:', e.message);
        }
    }, []);

    // ── Fetch live snapshot from /api/city-dashboard ─────────────────────────
    const fetchCitySnapshot = useCallback(async (cityObj) => {
        if (!cityObj) return;
        setSnapshotLoading(true);
        try {
            const cityName = cityObj.name || cityObj;
            const res = await fetch(`${BACKEND}/api/city-dashboard?city=${encodeURIComponent(cityName)}`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            if (data.error) throw new Error(data.error);

            // ── Build flat snapshot (nulls preserved, nothing invented) ─────
            const snap = {
                ...data.metrics,            // aqi, pm25, pm10, no2, traffic_congestion,
                // temperature, humidity, vehicle_density,
                // energy_consumption, transit_delay
                city: data.city,
                country: data.country || '',
                coordinates: data.coordinates,
                predicted_traffic: data.predictions?.traffic_next || [],
                timestamp: data.timestamp
            };
            setCitySnapshot(snap);

            setApiHealth(data.api_health || { waqi: 'offline', openweather: 'offline', tomtom: 'offline', weather: 'offline' });
            setPredictionMeta({
                model: data.predictions?.model || 'unavailable',
                confidence: data.predictions?.confidence || 0,
                status: data.predictions?.status || 'Offline'
            });

            // ── Populate cityHistory from the charts block returned by dashboard
            // This avoids a second /api/history call on first load.
            if (data.charts?.timestamps?.length > 0) {
                const c = data.charts;
                const rows = c.timestamps.map((ts, i) => ({
                    timestamp: ts,
                    aqi: c.pollution_history?.[i] ?? null,
                    pm25: c.pm25_history?.[i] ?? null,
                    pm10: c.pm10_history?.[i] ?? null,
                    no2: null,
                    traffic_congestion: c.traffic_history?.[i] ?? null,
                    vehicle_density: c.vehicle_density_history?.[i] ?? null,
                    vehicles_estimate: c.vehicle_density_history?.[i] ?? null,
                    energy_consumption: c.energy_history?.[i] ?? null,
                    transit_delay: c.transit_delay_history?.[i] ?? null,
                    temperature: c.temperature_history?.[i] ?? null,
                    humidity: c.humidity_history?.[i] ?? null,
                    co2_emission: c.vehicle_density_history?.[i] != null ? Math.round(c.vehicle_density_history[i] * 0.12) : null
                }));
                setCityHistory(rows);
            }

            // ── Fire threshold alerts immediately (no 30s wait) ─────────────
            const derived = deriveAlertsFromSnapshot(snap);
            if (derived.length > 0) pushAlerts(derived);

        } catch (e) {
            console.warn('[CityContext] fetchCitySnapshot failed:', e.message);
        } finally {
            setSnapshotLoading(false);
        }
    }, [pushAlerts]);

    // ── changeCity ──────────────────────────────────────────────────────────
    const changeCity = useCallback((newCity) => {
        setCity(newCity);
        setCitySnapshot(null);
        setCityHistory([]);           // clear chart — only real data will fill it
        setApiHealth({ waqi: 'offline', openweather: 'offline', tomtom: 'offline', weather: 'offline' });
        clearAlerts();
        try { sessionStorage.setItem('citypulse_city', JSON.stringify(newCity)); } catch { /**/ }
        emitLocation(newCity);
        fetchCitySnapshot(newCity);
    }, [emitLocation, fetchCitySnapshot, clearAlerts]);

    // ── locateMe ─────────────────────────────────────────────────────────────
    const locateMe = useCallback(() => {
        if (!('geolocation' in navigator)) { setLocationError('Geolocation not supported.'); return; }
        setLocating(true);
        setLocationError(null);
        navigator.geolocation.getCurrentPosition(
            async (pos) => {
                const { latitude, longitude } = pos.coords;
                try {
                    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json`);
                    const d = await r.json();
                    const nm = d.address?.city || d.address?.town || d.address?.village || d.address?.county || 'My Location';
                    const detected = { name: nm, country: d.address?.country || '', lat: parseFloat(latitude.toFixed(6)), lon: parseFloat(longitude.toFixed(6)), isCurrentLocation: true };
                    setCity(detected);
                    setCityHistory([]);
                    try { sessionStorage.setItem('citypulse_city', JSON.stringify(detected)); } catch { /**/ }
                    emitLocation(detected);
                    fetchCitySnapshot(detected);
                } catch {
                    const fb = { name: 'My Location', country: '', lat: parseFloat(latitude.toFixed(6)), lon: parseFloat(longitude.toFixed(6)), isCurrentLocation: true };
                    setCity(fb); setCityHistory([]); emitLocation(fb); fetchCitySnapshot(fb);
                } finally { setLocating(false); }
            },
            (err) => {
                setLocating(false);
                setLocationError(err.code === 1 ? 'Location access denied.' : 'Could not detect your location.');
                if (!city) {
                    const fb = { name: 'New York', country: 'United States', lat: 40.7128, lon: -74.006, isCurrentLocation: false };
                    setCity(fb); setCityHistory([]); emitLocation(fb); fetchCitySnapshot(fb);
                }
            },
            { timeout: 12000, enableHighAccuracy: false }
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [emitLocation, fetchCitySnapshot]);

    // ── On mount: restore from sessionStorage or auto-geolocate ─────────────
    useEffect(() => {
        try {
            const stored = sessionStorage.getItem('citypulse_city');
            if (stored) {
                const parsed = JSON.parse(stored);
                if (parsed?.lat && parsed?.lon) { setCity(parsed); fetchCitySnapshot(parsed); return; }
            }
        } catch { /**/ }
        locateMe();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── Re-emit on socket reconnect ──────────────────────────────────────────
    useEffect(() => {
        if (socket && city) socket.emit('set_location', { lat: city.lat, lng: city.lon, cityName: city.name });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [socket]);

    // ── 30-second polling ────────────────────────────────────────────────────
    // fetchCitySnapshot already appends the new row.  We also poll /api/history
    // so the chart stays in sync even if the user keeps the tab open long-term.
    useEffect(() => {
        if (!city) return;
        const snapshotInterval = setInterval(() => fetchCitySnapshot(city), 30000);
        const historyInterval = setInterval(() => fetchHistory(city.name), 30000);
        return () => { clearInterval(snapshotInterval); clearInterval(historyInterval); };
    }, [city, fetchCitySnapshot, fetchHistory]);

    return (
        <CityContext.Provider value={{
            city,
            changeCity,
            locateMe,
            locating,
            locationError,
            citySnapshot,
            cityHistory,
            snapshotLoading,
            apiHealth,
            predictionMeta,
            liveAlerts
        }}>
            {children}
        </CityContext.Provider>
    );
};

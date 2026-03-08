/**
 * realDataService.js
 *
 * Fetches live data from external APIs with proper per-city caching.
 * Priority order for each metric:
 *   1. Premium key API (TomTom / WAQI / OpenWeather / ElectricityMap)
 *   2. Free keyless fallback (Open-Meteo / OSRM / Overpass)
 *   3. Last successful cached response for this city (never random)
 */

const TOMTOM_API_KEY = process.env.TOMTOM_API_KEY || '';
const WAQI_API_KEY = process.env.WAQI_API_KEY || '';
const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY || '';
const ELECTRICITYMAP_API_KEY = process.env.ELECTRICITYMAP_API_KEY || '';

// ─── Per-city last-good cache (survives individual fetch failures) ─────────────
const _lastGood = {
    traffic: {},   // keyed by `${lat},${lng}`
    airQuality: {},
    weather: {},
    energy: {},
    transit: {},
};

// Latest aggregated telemetry for the active city
let latestCityTelemetry = null;

const cityKey = (lat, lng) => `${Number(lat).toFixed(3)},${Number(lng).toFixed(3)}`;

// ─── Helper: safe fetch with timeout ─────────────────────────────────────────
const safeFetch = async (url, opts = {}, timeoutMs = 7000) => {
    const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res.json();
};

// ─── Geocoding: City Name → { lat, lon, name, country } ────────────────────
/**
 * Converts a city name string to geographic coordinates.
 * Priority: OpenWeather Geocoding API → Nominatim (OSM, keyless fallback)
 */
const geocodeCityName = async (cityName) => {
    if (OPENWEATHER_API_KEY) {
        try {
            const url = `http://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(cityName)}&limit=1&appid=${OPENWEATHER_API_KEY}`;
            const data = await safeFetch(url);
            if (Array.isArray(data) && data.length > 0) {
                const r = data[0];
                console.log(`[Geocode] OpenWeather → "${cityName}" = [${r.lat}, ${r.lon}]`);
                return { lat: r.lat, lon: r.lon, name: r.name, country: r.country };
            }
        } catch (e) {
            console.warn(`[Geocode] OpenWeather failed: ${e.message}`);
        }
    }
    // Nominatim fallback (free, keyless)
    try {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(cityName)}&format=json&limit=1&addressdetails=1`;
        const data = await safeFetch(url, { headers: { 'User-Agent': 'CityPulse/1.0' } });
        if (Array.isArray(data) && data.length > 0) {
            const r = data[0];
            const name = r.address?.city || r.address?.town || r.address?.village || cityName;
            console.log(`[Geocode] Nominatim → "${cityName}" = [${r.lat}, ${r.lon}]`);
            return { lat: parseFloat(r.lat), lon: parseFloat(r.lon), name, country: r.address?.country || '' };
        }
    } catch (e) {
        console.warn(`[Geocode] Nominatim failed: ${e.message}`);
    }
    console.warn(`[Geocode] Could not geocode "${cityName}"`);
    return null;
};


const fetchTrafficData = async (lat, lng) => {
    const ck = cityKey(lat, lng);

    // TomTom (premium)
    if (TOMTOM_API_KEY) {
        try {
            const url = `https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${lat},${lng}&key=${TOMTOM_API_KEY}`;
            const data = await safeFetch(url);
            const flow = data.flowSegmentData;
            const freeFlowSpeed = flow.freeFlowSpeed || 1;
            const congestion = Math.max(0, Math.min(100, (1 - flow.currentSpeed / freeFlowSpeed) * 100));
            const result = {
                congestion_level: Math.round(congestion),
                vehicle_count: flow.currentTravelTime || 0,
                speed: flow.currentSpeed || 0,
                source: 'tomtom'
            };
            _lastGood.traffic[ck] = result;
            console.log(`[Traffic] TomTom → congestion ${result.congestion_level}%`);
            return result;
        } catch (e) {
            console.warn(`[Traffic] TomTom failed: ${e.message}`);
        }
    }

    // OSRM (free, keyless)
    try {
        const dLat = lat + 0.02, dLng = lng + 0.02;
        const url = `https://router.project-osrm.org/route/v1/driving/${lng},${lat};${dLng},${dLat}?overview=false`;
        const data = await safeFetch(url);
        const route = data.routes?.[0];
        if (!route) throw new Error('No OSRM route');
        const durationRatio = route.distance > 0 ? (route.duration / route.distance) * 10 : 2;
        const congestion = Math.min(100, Math.max(0, durationRatio * 50));
        const result = {
            congestion_level: Math.round(congestion),
            vehicle_count: Math.round(route.duration),
            speed: Math.round(route.distance / Math.max(1, route.duration) * 3.6),
            source: 'osrm'
        };
        _lastGood.traffic[ck] = result;
        console.log(`[Traffic] OSRM → congestion ${result.congestion_level}%`);
        return result;
    } catch (e) {
        console.warn(`[Traffic] OSRM failed: ${e.message}`);
    }

    // Last good cached value
    if (_lastGood.traffic[ck]) {
        console.log(`[Traffic] Using cached data for ${ck}`);
        return { ..._lastGood.traffic[ck], source: 'cache' };
    }

    // Absolute fallback — static neutral value (NOT random)
    return { congestion_level: 45, vehicle_count: 120, speed: 35, source: 'default' };
};

// ─── 2. AIR QUALITY ──────────────────────────────────────────────────────────
const fetchAirQualityData = async (lat, lng, cityName) => {
    const ck = cityKey(lat, lng);

    // WAQI (premium — supports city name lookup too)
    if (WAQI_API_KEY) {
        try {
            // Try geo-based lookup first, then city name as fallback
            const url = `https://api.waqi.info/feed/geo:${lat};${lng}/?token=${WAQI_API_KEY}`;
            const data = await safeFetch(url);
            if (data.status === 'ok') {
                const iaqi = data.data.iaqi || {};
                const result = {
                    aqi: data.data.aqi || 0,
                    pm2_5: iaqi.pm25?.v ?? 0,
                    pm10: iaqi.pm10?.v ?? 0,
                    co: iaqi.co?.v ?? 0,
                    no2: iaqi.no2?.v ?? 0,
                    forecast: [],
                    source: 'waqi'
                };
                _lastGood.airQuality[ck] = result;
                console.log(`[AQI] WAQI → AQI ${result.aqi}`);
                return result;
            }
        } catch (e) {
            console.warn(`[AQI] WAQI failed: ${e.message}`);
        }
    }

    // OpenWeatherMap Air Pollution (premium)
    if (OPENWEATHER_API_KEY) {
        try {
            const url = `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lng}&appid=${OPENWEATHER_API_KEY}`;
            const data = await safeFetch(url);
            const comp = data.list?.[0]?.components || {};
            const aqiIndex = data.list?.[0]?.main?.aqi ?? 2; // 1-5 scale
            // Convert OWM 1-5 AQI to 0-500 scale roughly
            const aqi = Math.round(aqiIndex * 50);
            const result = {
                aqi,
                pm2_5: comp.pm2_5 ?? 0,
                pm10: comp.pm10 ?? 0,
                co: comp.co ?? 0,
                no2: comp.no2 ?? 0,
                forecast: [],
                source: 'openweather'
            };
            _lastGood.airQuality[ck] = result;
            console.log(`[AQI] OpenWeather Air Pollution → AQI ${result.aqi}`);
            return result;
        } catch (e) {
            console.warn(`[AQI] OpenWeather failed: ${e.message}`);
        }
    }

    // Open-Meteo AQI (free, keyless)
    try {
        const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,european_aqi&hourly=european_aqi&timezone=auto&forecast_days=1`;
        const data = await safeFetch(url);
        const a = data.current || {};
        const result = {
            aqi: a.european_aqi ?? 30,
            pm2_5: a.pm2_5 ?? 15,
            pm10: a.pm10 ?? 25,
            co: a.carbon_monoxide ?? 200,
            no2: a.nitrogen_dioxide ?? 20,
            forecast: (data.hourly?.european_aqi || []).slice(0, 12).map((val, i) => ({
                time: data.hourly.time[i],
                val: val ?? 0
            })),
            source: 'open-meteo'
        };
        _lastGood.airQuality[ck] = result;
        console.log(`[AQI] Open-Meteo → AQI ${result.aqi}`);
        return result;
    } catch (e) {
        console.warn(`[AQI] Open-Meteo failed: ${e.message}`);
    }

    // Last good cache
    if (_lastGood.airQuality[ck]) {
        console.log(`[AQI] Using cached data for ${ck}`);
        return { ..._lastGood.airQuality[ck], source: 'cache' };
    }

    return { aqi: 45, pm2_5: 20, pm10: 30, co: 250, no2: 25, forecast: [], source: 'default' };
};

// ─── 3. WEATHER ──────────────────────────────────────────────────────────────
const fetchWeatherData = async (lat, lng) => {
    const ck = cityKey(lat, lng);

    // OpenWeatherMap (premium)
    if (OPENWEATHER_API_KEY) {
        try {
            const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lng}&appid=${OPENWEATHER_API_KEY}&units=metric`;
            const data = await safeFetch(url);
            const result = {
                temp: data.main.temp,
                humidity: data.main.humidity,
                windSpeed: data.wind.speed,
                pressure: data.main.pressure,
                description: data.weather?.[0]?.description || '',
                forecast: [],
                source: 'openweather'
            };
            _lastGood.weather[ck] = result;
            console.log(`[Weather] OpenWeather → ${result.temp}°C, humidity ${result.humidity}%`);
            return result;
        } catch (e) {
            console.warn(`[Weather] OpenWeather failed: ${e.message}`);
        }
    }

    // Open-Meteo (free, keyless)
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure&hourly=temperature_2m&timezone=auto&forecast_days=1`;
        const data = await safeFetch(url);
        const w = data.current || {};
        const result = {
            temp: w.temperature_2m ?? 22,
            humidity: w.relative_humidity_2m ?? 55,
            windSpeed: w.wind_speed_10m ?? 10,
            pressure: w.surface_pressure ?? 1013,
            description: '',
            forecast: (data.hourly?.temperature_2m || []).slice(0, 12).map((val, i) => ({
                time: data.hourly.time[i],
                val: val ?? 22
            })),
            source: 'open-meteo'
        };
        _lastGood.weather[ck] = result;
        console.log(`[Weather] Open-Meteo → ${result.temp}°C`);
        return result;
    } catch (e) {
        console.warn(`[Weather] Open-Meteo failed: ${e.message}`);
    }

    // Last good cache
    if (_lastGood.weather[ck]) {
        console.log(`[Weather] Using cached data for ${ck}`);
        return { ..._lastGood.weather[ck], source: 'cache' };
    }

    return { temp: 22, humidity: 55, windSpeed: 10, pressure: 1013, description: '', forecast: [], source: 'default' };
};

// ─── 4. ENERGY ───────────────────────────────────────────────────────────────
const fetchEnergyData = async (lat, lng) => {
    const ck = cityKey(lat, lng);

    // ElectricityMap (premium)
    if (ELECTRICITYMAP_API_KEY) {
        try {
            const url = `https://api.electricitymap.org/v3/power-breakdown/latest?lat=${lat}&lon=${lng}`;
            const data = await safeFetch(url, { headers: { 'auth-token': ELECTRICITYMAP_API_KEY } });
            const result = {
                consumption_mw: data.powerConsumptionTotal ?? 500,
                renewable_percentage: data.renewablePercentage ?? 30,
                grid_stability: 0.98,
                source: 'electricitymap'
            };
            _lastGood.energy[ck] = result;
            console.log(`[Energy] ElectricityMap → ${result.consumption_mw}MW, ${result.renewable_percentage}% renewable`);
            return result;
        } catch (e) {
            console.warn(`[Energy] ElectricityMap failed: ${e.message}`);
        }
    }

    // Open-Meteo solar + wind proxy (free)
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=shortwave_radiation,wind_speed_10m`;
        const data = await safeFetch(url);
        const c = data.current || {};
        const solarGen = (c.shortwave_radiation ?? 0) * 0.12;
        const windGen = (c.wind_speed_10m ?? 0) * 6;
        const baseLoad = 400;
        const totalMW = Math.round(baseLoad + solarGen + windGen);
        const renPct = Math.min(100, Math.round(((solarGen + windGen) / Math.max(1, totalMW)) * 100));
        const result = {
            consumption_mw: totalMW,
            renewable_percentage: renPct,
            grid_stability: 0.96,
            source: 'open-meteo-proxy'
        };
        _lastGood.energy[ck] = result;
        console.log(`[Energy] Open-Meteo proxy → ${totalMW}MW, ${renPct}% renewable`);
        return result;
    } catch (e) {
        console.warn(`[Energy] Open-Meteo proxy failed: ${e.message}`);
    }

    // Last good cache
    if (_lastGood.energy[ck]) {
        console.log(`[Energy] Using cached data for ${ck}`);
        return { ..._lastGood.energy[ck], source: 'cache' };
    }

    return { consumption_mw: 550, renewable_percentage: 35, grid_stability: 0.96, source: 'default' };
};

// ─── 5. TRANSIT ──────────────────────────────────────────────────────────────
const fetchTransitData = async (lat, lng) => {
    const ck = cityKey(lat, lng);

    // Overpass API (OSM) — counts active transit stops within 2km
    try {
        const query = `[out:json][timeout:7];(node["highway"="bus_stop"](around:2000,${lat},${lng});node["railway"="station"](around:2000,${lat},${lng}););out count;`;
        const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;
        const data = await safeFetch(url, {}, 8000);
        const stopCount = parseInt(data.elements?.[0]?.tags?.nodes ?? 0, 10);
        const hour = new Date().getHours();
        const rush = (hour >= 7 && hour < 10) || (hour >= 16 && hour < 19);
        const baseDelay = rush ? 4.5 : 1.2;
        const delay = parseFloat((stopCount > 50 ? baseDelay * 1.5 : baseDelay).toFixed(1));
        const result = {
            active_stations: stopCount,
            delay_minutes: delay,
            passenger_count: stopCount * (rush ? 18 : 5),
            source: 'osm-overpass'
        };
        _lastGood.transit[ck] = result;
        console.log(`[Transit] OSM Overpass → ${stopCount} stops, ${delay}min delay`);
        return result;
    } catch (e) {
        console.warn(`[Transit] Overpass failed: ${e.message}`);
    }

    // Last good cache
    if (_lastGood.transit[ck]) {
        console.log(`[Transit] Using cached data for ${ck}`);
        return { ..._lastGood.transit[ck], source: 'cache' };
    }

    const hour = new Date().getHours();
    const rush = (hour >= 7 && hour < 10) || (hour >= 16 && hour < 19);
    return { active_stations: 15, delay_minutes: rush ? 3.5 : 1.5, passenger_count: rush ? 200 : 80, source: 'default' };
};

// ─── PRIMARY SYNC FUNCTION ───────────────────────────────────────────────────
/**
 * Pulls all external API data in parallel, assembles the telemetry packet,
 * and returns it. Uses per-type caching so one failing API never kills the rest.
 */
const syncCityTelemetry = async (lat, lng, cityName) => {
    console.log(`\n[CityPulse] ─── Syncing data for "${cityName}" [${lat}, ${lng}] ───`);

    const [traffic, airQuality, weather, energy, transit] = await Promise.all([
        fetchTrafficData(lat, lng),
        fetchAirQualityData(lat, lng, cityName),
        fetchWeatherData(lat, lng),
        fetchEnergyData(lat, lng),
        fetchTransitData(lat, lng),
    ]);

    latestCityTelemetry = {
        lat, lng, cityName,
        timestamp: new Date(),
        traffic,
        airQuality,
        weather,
        energy,
        transit,
    };

    console.log(`[CityPulse] ─── Sync complete: Traffic ${traffic.congestion_level}% | AQI ${airQuality.aqi} | ${weather.temp}°C | ${energy.consumption_mw}MW | Delay ${transit.delay_minutes}min ───`);
    return latestCityTelemetry;
};

const getLatestTelemetry = () => latestCityTelemetry;

/**
 * Returns a unified city-data snapshot in the dashboard-friendly format:
 * {
 *   city, traffic_congestion, air_quality_aqi,
 *   energy_consumption, transit_delay,
 *   pm2_5, pm10, temperature, humidity, wind_speed,
 *   renewable_percentage, grid_stability,
 *   timestamp, sources
 * }
 */
const getCityDataSnapshot = () => {
    const t = latestCityTelemetry;
    if (!t) return null;

    const snapshot = {
        city: t.cityName,
        lat: t.lat,
        lng: t.lng,

        // Core KPIs (named as user requested)
        traffic_congestion: t.traffic.congestion_level,
        air_quality_aqi: t.airQuality.aqi,
        energy_consumption: t.energy.consumption_mw,
        transit_delay: t.transit.delay_minutes,

        // Extended environmental metrics
        pm2_5: t.airQuality.pm2_5,
        pm10: t.airQuality.pm10,
        co: t.airQuality.co,
        no2: t.airQuality.no2,
        temperature: t.weather.temp,
        humidity: t.weather.humidity,
        wind_speed: t.weather.windSpeed,
        pressure: t.weather.pressure,

        // Energy details
        renewable_percentage: t.energy.renewable_percentage,
        grid_stability: t.energy.grid_stability,

        // Transit details
        active_stations: t.transit.active_stations,
        passenger_count: t.transit.passenger_count,

        // Alerts derived from thresholds
        alerts: [
            ...(t.airQuality.aqi > 150 ? [{ type: 'hazardous_air_quality', severity: 'critical', value: t.airQuality.aqi, unit: 'AQI' }] : []),
            ...(t.traffic.congestion_level > 70 ? [{ type: 'severe_traffic_congestion', severity: 'high', value: t.traffic.congestion_level, unit: '%' }] : []),
        ],

        // AQI forecast for charts
        aqi_forecast: t.airQuality.forecast || [],

        // Source attribution
        sources: {
            traffic: t.traffic.source,
            airQuality: t.airQuality.source,
            weather: t.weather.source,
            energy: t.energy.source,
            transit: t.transit.source,
        },

        timestamp: t.timestamp,
    };

    return snapshot;
};

module.exports = {
    syncCityTelemetry,
    getLatestTelemetry,
    getCityDataSnapshot,
    geocodeCityName,
};

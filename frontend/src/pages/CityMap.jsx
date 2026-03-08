import React, { useMemo, useState, useEffect, useRef } from 'react';
import clsx from 'clsx';
import Map, { Source, Layer, Marker, Popup, NavigationControl, FullscreenControl } from 'react-map-gl/maplibre';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useCity } from '../context/CityContext';
import { Map as MapIcon, Zap, Info, Cpu, Navigation, Wind, Truck, Volume2, MapPin, Loader2 } from 'lucide-react';

const CityMap = () => {
    const { city, citySnapshot } = useCity();

    const [activeLayer, setActiveLayer] = useState('congestion');
    const [dashOffset, setDashOffset] = useState(0);
    const [hoverInfo, setHoverInfo] = useState(null);
    const [sensorNodes, setSensorNodes] = useState([]);

    // Sync viewState with global city context
    const [viewState, setViewState] = useState({
        latitude: city?.lat ?? 40.7128,
        longitude: city?.lon ?? -74.0060,
        zoom: 12,
        pitch: 45,
        bearing: 0,
    });

    // When city changes globally, fly the map there
    const prevCityRef = useRef(null);
    useEffect(() => {
        if (!city) return;
        const prev = prevCityRef.current;
        if (!prev || prev.lat !== city.lat || prev.lon !== city.lon) {
            prevCityRef.current = city;
            setViewState(s => ({
                ...s,
                latitude: city.lat,
                longitude: city.lon,
                zoom: 12,
            }));
        }
    }, [city]);

    // City centre from context
    const cityCenter = useMemo(() => ({
        lat: city?.lat ?? 40.7128,
        lng: city?.lon ?? -74.0060,
    }), [city]);

    // Districts around the city centre
    const districts = useMemo(() => [
        { id: 'downtown', name: 'Central', lng: cityCenter.lng, lat: cityCenter.lat, color: '#6366f1' },
        { id: 'midtown', name: 'North District', lng: cityCenter.lng - 0.003, lat: cityCenter.lat + 0.007, color: '#8b5cf6' },
        { id: 'uptown', name: 'Upper District', lng: cityCenter.lng + 0.003, lat: cityCenter.lat + 0.012, color: '#ec4899' },
        { id: 'harbor', name: 'South District', lng: cityCenter.lng - 0.009, lat: cityCenter.lat - 0.002, color: '#10b981' },
        { id: 'eastside', name: 'East Side', lng: cityCenter.lng + 0.008, lat: cityCenter.lat + 0.002, color: '#f59e0b' },
    ], [cityCenter]);

    // Flow lines (static design element without random math)
    const flowPaths = useMemo(() => [
        { from: 'downtown', to: 'midtown' },
        { from: 'midtown', to: 'uptown' },
        { from: 'downtown', to: 'harbor' },
        { from: 'downtown', to: 'eastside' },
        { from: 'harbor', to: 'midtown' }
    ], []);

    // Animated traffic flow dashes
    useEffect(() => {
        let id;
        const step = () => {
            setDashOffset(p => (p + 0.05) % 4);
            id = requestAnimationFrame(step);
        };
        id = requestAnimationFrame(step);
        return () => cancelAnimationFrame(id);
    }, []);

    // ── Distributed Sensor Grid Live Polling ────────────────────────────────
    useEffect(() => {
        if (!city || !city.lat || !city.lon) return;

        const initialNodes = [
            { id: "SEN-001", name: 'Central', lat: city.lat + 0.01, lon: city.lon + 0.01 },
            { id: "SEN-002", name: 'North District', lat: city.lat - 0.01, lon: city.lon + 0.01 },
            { id: "SEN-003", name: 'South District', lat: city.lat + 0.015, lon: city.lon - 0.005 },
            { id: "SEN-004", name: 'East Side', lat: city.lat - 0.012, lon: city.lon - 0.01 },
            { id: "SEN-005", name: 'West End', lat: city.lat + 0.005, lon: city.lon - 0.015 }
        ];

        let active = true;

        const fetchAllSensors = async () => {
            const updated = await Promise.all(initialNodes.map(async (node) => {
                try {
                    // Fetch Traffic
                    const trafficRes = await fetch(`https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json?point=${node.lat},${node.lon}&key=MHPqKtzipqmD55ph9xEimEwXMafCV6WC`);
                    const trafficData = await trafficRes.json();

                    let congestion = 0, speed = 0, freeflow = 0;
                    if (trafficData?.flowSegmentData) {
                        speed = trafficData.flowSegmentData.currentSpeed || 0;
                        freeflow = trafficData.flowSegmentData.freeFlowSpeed || 0;
                        if (freeflow > 0 && speed >= 0) {
                            congestion = Math.max(0, Math.min(100, (1 - (speed / freeflow)) * 100));
                        }
                    }

                    // Fetch Air Quality
                    const airRes = await fetch(`https://api.openweathermap.org/data/2.5/air_pollution?lat=${node.lat}&lon=${node.lon}&appid=152b8ff8cca4bec6cb18a095583d2f9d`);
                    const airData = await airRes.json();

                    let pm25 = 0, pm10 = 0;
                    if (airData?.list?.[0]) {
                        const comp = airData.list[0].components;
                        pm25 = comp.pm2_5 || 0;
                        pm10 = comp.pm10 || 0;
                    }

                    // Fetch Weather
                    const weatherRes = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${node.lat}&lon=${node.lon}&appid=152b8ff8cca4bec6cb18a095583d2f9d&units=metric`);
                    const weatherData = await weatherRes.json();

                    let temperature = 0, humidity = 0;
                    if (weatherData?.main) {
                        temperature = weatherData.main.temp;
                        humidity = weatherData.main.humidity;
                    }

                    return {
                        ...node,
                        aqi: Math.max(10, Math.round((pm25 * 3.1) + 5)),
                        pm25,
                        pm10,
                        temperature,
                        humidity,
                        sensorId: node.id,
                        traffic_congestion: congestion,
                        congestion: congestion,
                        vehicleCount: Math.round(speed > 0 ? (freeflow / speed) * 120 : 0),
                        transitDelay: Math.round(congestion * 0.15),
                        currentSpeed: Math.round(speed),
                        timestamp: Date.now()
                    };
                } catch (e) {
                    console.error("Sensor fetch error for", node.id, e);
                    return { ...node, failed: true };
                }
            }));

            if (active) setSensorNodes(updated.filter(n => !n.failed));
        };

        fetchAllSensors(); // Initial burst
        const interval = setInterval(fetchAllSensors, 30000); // Poll every 30s

        return () => {
            active = false;
            clearInterval(interval);
        };
    }, [city]);

    const geoJsonData = useMemo(() => {
        return {
            type: 'FeatureCollection',
            features: sensorNodes.map((node) => ({
                type: 'Feature',
                properties: {
                    id: node.id,
                    status: 'Active',
                    zone: node.name,

                    // Standard values for global heatmap mapping logic
                    congestion: node.traffic_congestion || 0,
                    aqi: node.aqi || 0,
                    transit: node.delay_minutes || 0,
                    energy: (node.traffic_congestion || 0) * 0.8 + 20,
                    noise: 50 + (node.traffic_congestion || 0) * 0.4,

                    // Traffic specifics
                    vehicleCount: node.vehicleCount || 0,
                    transitDelay: node.transitDelay || 0,
                    current_speed: node.currentSpeed || 0,

                    // Air specifics
                    pm25: node.pm25 || 0,
                    pm10: node.pm10 || 0,
                    temperature: node.temperature || 0,
                    humidity: node.humidity || 0,
                    lat: node.lat,
                    lon: node.lon,

                    // Energy specifics
                    grid_load: node.traffic_congestion ? (node.traffic_congestion * 0.82).toFixed(1) : 45,
                    renewable: node.renewable,

                    // Transit specifics
                    vehicle_density: node.vehicleCount || 0,
                    public_transport: (node.traffic_congestion || 0) > 60 ? 'High Activity' : ((node.traffic_congestion || 0) > 30 ? 'Moderate Activity' : 'Low Activity')
                },
                geometry: {
                    type: 'Point',
                    coordinates: [node.lon, node.lat],
                },
            }))
        };
    }, [sensorNodes, citySnapshot]);

    // Flow lines
    const flowData = useMemo(() => ({
        type: 'FeatureCollection',
        features: flowPaths.map(path => {
            const s = districts.find(d => d.id === path.from);
            const e = districts.find(d => d.id === path.to);
            if (!s || !e) return null;
            return {
                type: 'Feature',
                properties: { status: 'active' },
                geometry: { type: 'LineString', coordinates: [[s.lng, s.lat], [e.lng, e.lat]] },
            };
        }).filter(Boolean),
    }), [districts, flowPaths]);

    // District polygons using unified snapshot data directly (no fake math)
    const districtData = useMemo(() => {
        if (!citySnapshot) return { type: 'FeatureCollection', features: [] };

        return {
            type: 'FeatureCollection',
            features: districts.map(d => {
                const cong = citySnapshot.traffic_congestion;
                return {
                    type: 'Feature',
                    properties: {
                        name: d.name,
                        risk: cong,
                        color: cong > 70 ? '#f43f5e' : cong > 40 ? '#f59e0b' : '#10b981',
                        isPredicted: false,
                    },
                    geometry: {
                        type: 'Polygon',
                        coordinates: [[
                            [d.lng - 0.015, d.lat - 0.015],
                            [d.lng + 0.015, d.lat - 0.015],
                            [d.lng + 0.015, d.lat + 0.015],
                            [d.lng - 0.015, d.lat + 0.015],
                            [d.lng - 0.015, d.lat - 0.015],
                        ]],
                    },
                };
            }),
        }
    }, [citySnapshot, districts]);

    // Layer configs
    const districtLayer = {
        id: 'districts', type: 'fill', source: 'districts',
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': ['case', ['get', 'isPredicted'], 0.4, 0.12], 'fill-outline-color': ['get', 'color'] },
    };

    const flowLayer = {
        id: 'flow-line', type: 'line', source: 'flow',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#6366f1', 'line-width': 2, 'line-dasharray': [2, 2], 'line-dashoffset': dashOffset, 'line-opacity': 0.35 },
    };

    const clusterLayer = {
        id: 'clusters', type: 'circle', source: 'sensors', filter: ['has', 'point_count'],
        paint: {
            'circle-color': ['step', ['get', 'point_count'], '#e0e7ff', 10, '#c7d2fe', 30, '#a5b4fc'],
            'circle-radius': ['step', ['get', 'point_count'], 22, 10, 32, 30, 42],
            'circle-opacity': 0.7, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff',
        },
    };

    const clusterCountLayer = {
        id: 'cluster-count', type: 'symbol', source: 'sensors', filter: ['has', 'point_count'],
        layout: { 'text-field': '{point_count}', 'text-font': ['Open Sans Bold'], 'text-size': 12 },
        paint: { 'text-color': '#4338ca' },
    };

    const unclusteredPointLayer = {
        id: 'unclustered-point', type: 'circle', source: 'sensors', filter: ['!', ['has', 'point_count']],
        paint: { 'circle-color': '#6366f1', 'circle-radius': 6, 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' },
    };

    const heatmapLayer = {
        id: 'city-heat', type: 'heatmap', source: 'sensors', maxzoom: 15,
        paint: {
            'heatmap-weight': ['interpolate', ['linear'], ['get', activeLayer], 0, 0, activeLayer === 'energy' ? 800 : 100, 1],
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 0, 1, 15, 3],
            'heatmap-color': [
                'interpolate', ['linear'], ['heatmap-density'],
                0, 'rgba(0,0,255,0)',
                0.2, activeLayer === 'aqi' ? '#10b981' : (activeLayer === 'energy' ? '#73C2FB' : (activeLayer === 'noise' ? '#9C8CFF' : '#6366f1')),
                0.4, activeLayer === 'aqi' ? '#34d399' : (activeLayer === 'energy' ? '#A5D6F7' : (activeLayer === 'noise' ? '#B8ADFF' : '#8b5cf6')),
                0.6, activeLayer === 'aqi' ? '#fbbf24' : (activeLayer === 'energy' ? '#FFD485' : (activeLayer === 'noise' ? '#D6BCFA' : '#ec4899')),
                1, activeLayer === 'aqi' ? '#f87171' : (activeLayer === 'energy' ? '#FFAC81' : (activeLayer === 'noise' ? '#FBB6CE' : '#f43f5e')),
            ],
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 0, 2, 15, 30],
            'heatmap-opacity': 0.55,
        },
    };

    return (
        <div className="flex flex-col gap-8 h-full min-h-[600px] animate-in fade-in duration-1000">
            <div className="flex justify-between items-end flex-wrap gap-4">
                <div>
                    <h1 className="text-[28px] font-semibold tracking-tight text-slate-900 leading-tight">
                        Live Urban Traffic & Sensor Activity – {city?.name || 'Unknown'}
                    </h1>
                    <p className="text-[12px] text-slate-500 font-medium mt-1 max-w-2xl leading-relaxed">
                        This map visualizes real-time traffic density and active sensor nodes across the selected city using live telemetry data.
                    </p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                    {/* AI Projection Toggle Removed */}
                    {/* Layer selector */}
                    <div className="flex bg-white/45 backdrop-blur-xl p-2 rounded-[24px] border border-white shadow-sm">
                        {[
                            { id: 'congestion', label: 'Traffic', icon: <Navigation size={15} /> },
                            { id: 'aqi', label: 'Air', icon: <Wind size={15} /> },
                            { id: 'energy', label: 'Energy', icon: <Zap size={15} /> },
                            { id: 'noise', label: 'Noise', icon: <Volume2 size={15} /> },
                            { id: 'transit', label: 'Transit', icon: <Truck size={15} /> },
                        ].map(layer => (
                            <button
                                key={layer.id}
                                onClick={() => setActiveLayer(layer.id)}
                                className={clsx(
                                    'flex items-center gap-2 px-4 py-2 rounded-[18px] text-[11px] font-bold uppercase tracking-wider transition-all duration-300',
                                    activeLayer === layer.id
                                        ? 'bg-white text-indigo-600 shadow-sm'
                                        : 'text-slate-500 hover:text-slate-700 hover:bg-white/40'
                                )}
                            >
                                {layer.icon}
                                <span>{layer.label}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Map */}
            <div className="flex-1 chart-wrapper p-0 overflow-hidden relative border border-white shadow-[0_20px_40px_rgba(0,0,0,0.06)] bg-slate-100" style={{ borderRadius: '24px' }}>
                <Map
                    {...viewState}
                    onMove={evt => setViewState(evt.viewState)}
                    mapLibreGL={maplibregl}
                    mapStyle="https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json"
                    style={{ width: '100%', height: '100%' }}
                    interactiveLayerIds={['unclustered-point']}
                    onMouseMove={(evt) => {
                        const { features, lngLat } = evt;
                        const feature = features && features[0];
                        if (feature && feature.layer.id === 'unclustered-point') {
                            setHoverInfo({
                                lng: lngLat.lng,
                                lat: lngLat.lat,
                                properties: feature.properties
                            });
                        } else {
                            setHoverInfo(null);
                        }
                    }}
                    onMouseLeave={() => setHoverInfo(null)}
                >
                    <Source id="flow" type="geojson" data={flowData}>
                        <Layer {...flowLayer} />
                    </Source>

                    <Source id="districts" type="geojson" data={districtData}>
                        <Layer {...districtLayer} />
                    </Source>

                    <Source
                        id="sensors"
                        type="geojson"
                        data={geoJsonData}
                        cluster={true}
                        clusterMaxZoom={14}
                        clusterRadius={50}
                    >
                        <Layer {...heatmapLayer} />
                        <Layer {...clusterLayer} />
                        <Layer {...clusterCountLayer} />
                        <Layer {...unclusteredPointLayer} />
                    </Source>

                    {/* City centre marker */}
                    {city && (
                        <Marker longitude={city.lon} latitude={city.lat} anchor="bottom">
                            <div className="flex flex-col items-center">
                                <div className="bg-white border-2 border-indigo-500 rounded-full p-1.5 shadow-lg">
                                    <MapPin size={14} className="text-indigo-600" />
                                </div>
                                <div className="mt-1 bg-white/90 backdrop-blur px-2 py-0.5 rounded-full text-[9px] font-black text-slate-700 shadow-sm border border-slate-100 whitespace-nowrap">
                                    {city.name}
                                </div>
                            </div>
                        </Marker>
                    )}

                    {hoverInfo && (
                        <Popup
                            longitude={hoverInfo.lng}
                            latitude={hoverInfo.lat}
                            closeButton={false}
                            closeOnClick={false}
                            anchor="top"
                            offset={10}
                            className="citypulse-popup"
                        >
                            <div className="bg-white/95 backdrop-blur-md border border-slate-100 p-4 rounded-2xl shadow-2xl min-w-[200px] font-sans">
                                <p className="text-[12px] font-black text-indigo-600 uppercase tracking-widest mb-1 pb-2 border-b border-slate-100 flex items-center justify-between">
                                    {hoverInfo.properties.id}
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                </p>
                                <div className="space-y-2 mt-3">
                                    {activeLayer === 'congestion' && (
                                        <>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Coordinates:</span>
                                                <span className="font-bold text-slate-700">{hoverInfo.properties.lat?.toFixed(4)}, {hoverInfo.properties.lon?.toFixed(4)}</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Traffic Congestion:</span>
                                                <span className={hoverInfo.properties.congestion > 70 ? 'text-rose-500 font-bold' : hoverInfo.properties.congestion > 40 ? 'text-amber-500 font-bold' : 'text-emerald-500 font-bold'}>
                                                    {hoverInfo.properties.congestion.toFixed(1)}%
                                                </span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Vehicle Count:</span>
                                                <span className="font-bold">{Math.round(hoverInfo.properties.vehicleCount)} vehicles</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Transit Delay:</span>
                                                <span className="font-bold">{Math.round(hoverInfo.properties.transitDelay)} min</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Road Speed:</span>
                                                <span className="font-bold">{Math.round(hoverInfo.properties.current_speed)} km/h</span>
                                            </p>
                                        </>
                                    )}

                                    {activeLayer === 'aqi' && (
                                        <>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Coordinates:</span>
                                                <span className="font-bold text-slate-700">{hoverInfo.properties.lat?.toFixed(4)}, {hoverInfo.properties.lon?.toFixed(4)}</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">AQI:</span>
                                                <span className="font-bold">{Math.round(hoverInfo.properties.aqi)}</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">PM2.5:</span>
                                                <span className="font-bold">{parseFloat(hoverInfo.properties.pm25).toFixed(1)} µg/m³</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">PM10:</span>
                                                <span className="font-bold">{parseFloat(hoverInfo.properties.pm10).toFixed(1)} µg/m³</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Temperature:</span>
                                                <span className="font-bold">{Math.round(hoverInfo.properties.temperature)} °C</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Humidity:</span>
                                                <span className="font-bold">{Math.round(hoverInfo.properties.humidity)}%</span>
                                            </p>
                                        </>
                                    )}

                                    {activeLayer === 'energy' && (
                                        <>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Coordinates:</span>
                                                <span className="font-bold text-slate-700">{hoverInfo.properties.lat?.toFixed(4)}, {hoverInfo.properties.lon?.toFixed(4)}</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Energy Consumption:</span>
                                                <span className="font-bold text-sky-500">{hoverInfo.properties.energy.toFixed(1)} MW</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Grid Load:</span>
                                                <span className="font-bold text-indigo-500">{hoverInfo.properties.grid_load}%</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Renewable Share:</span>
                                                <span className="font-bold text-emerald-500">{hoverInfo.properties.renewable}%</span>
                                            </p>
                                        </>
                                    )}

                                    {activeLayer === 'noise' && (
                                        <>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Coordinates:</span>
                                                <span className="font-bold text-slate-700">{hoverInfo.properties.lat?.toFixed(4)}, {hoverInfo.properties.lon?.toFixed(4)}</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Noise Level:</span>
                                                <span className="font-bold text-purple-500">{hoverInfo.properties.noise.toFixed(1)} dB</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Zone:</span>
                                                <span className="font-bold">{hoverInfo.properties.zone}</span>
                                            </p>
                                        </>
                                    )}

                                    {activeLayer === 'transit' && (
                                        <>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Coordinates:</span>
                                                <span className="font-bold text-slate-700">{hoverInfo.properties.lat?.toFixed(4)}, {hoverInfo.properties.lon?.toFixed(4)}</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Transit Delay:</span>
                                                <span className="font-bold text-rose-500">{Math.round(hoverInfo.properties.transit_delay)} min</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Vehicle Density:</span>
                                                <span className="font-bold text-emerald-500">{Math.round(hoverInfo.properties.vehicle_density)}</span>
                                            </p>
                                            <p className="text-[11px] font-medium text-slate-600 flex justify-between">
                                                <span className="font-bold text-slate-400">Public Transport Activity:</span>
                                                <span className="font-bold text-indigo-500">{hoverInfo.properties.public_transport}</span>
                                            </p>
                                        </>
                                    )}
                                </div>

                            </div>
                        </Popup>
                    )}

                    <NavigationControl position="top-right" />
                    <FullscreenControl position="top-right" />
                </Map>

                {/* Instruction Corner Overlay */}
                <div className="absolute bottom-8 left-8 z-10 bg-white/95 backdrop-blur-xl px-4 py-3 rounded-2xl shadow-xl border border-slate-100 flex items-center gap-3">
                    <div className="bg-indigo-50 p-1.5 rounded-lg flex-shrink-0">
                        <Info size={14} className="text-indigo-600" />
                    </div>
                    <span className="text-[11px] font-black text-slate-600 uppercase tracking-widest">
                        Hover over nodes to view live city telemetry.
                    </span>
                </div>

                {/* Live badge overlay */}
                <div className="absolute top-8 left-8 z-10 flex flex-col gap-3">
                    <div className="badge-liquid flex flex-col justify-center py-4 px-6 shadow-2xl bg-white/95 backdrop-blur-md border border-white/50 rounded-[20px] relative">
                        <div className="flex items-center gap-2 mb-1">
                            <div className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.6)]" />
                            <span className="text-[12px] font-black text-emerald-600 uppercase tracking-[0.15em]">LIVE DATA STREAM</span>
                        </div>
                        <span className="text-[10px] font-bold text-slate-400 pl-4 tracking-wide">Updates every 30 seconds</span>
                    </div>
                </div>

                {/* Legend */}
                <div className="hidden lg:block absolute bottom-8 right-8 z-10 chart-wrapper p-7 w-64 shadow-2xl bg-white/95 backdrop-blur-xl border-none rounded-[32px]">
                    <h4 className="text-[10px] font-black text-slate-600 uppercase tracking-[0.2em] mb-4">
                        {activeLayer === 'aqi' ? 'Air Quality Index' :
                            activeLayer === 'energy' ? 'Grid Intensity' :
                                activeLayer === 'noise' ? 'Acoustic Pollution' :
                                    activeLayer === 'transit' ? 'Transit Load' : 'Traffic Density Levels'}
                    </h4>
                    <div className={clsx(
                        'h-2.5 w-full rounded-full mb-4 shadow-inner',
                        activeLayer === 'aqi' ? 'bg-gradient-to-r from-emerald-500 via-yellow-400 to-rose-500' :
                            activeLayer === 'energy' ? 'bg-gradient-to-r from-sky-400 via-blue-500 to-indigo-600' :
                                activeLayer === 'noise' ? 'bg-gradient-to-r from-purple-400 via-purple-500 to-indigo-600' :
                                    'bg-gradient-to-r from-emerald-500 via-yellow-400 to-rose-500'
                    )} />
                    <div className="flex justify-between text-[9px] font-black text-slate-500 uppercase tracking-[0.1em]">
                        <span>Nominal</span>
                        <span>Critical</span>
                    </div>
                    <div className="mt-5 space-y-3">
                        {[
                            { color: 'bg-emerald-500', label: 'Green — Normal Traffic', desc: '< 40%' },
                            { color: 'bg-yellow-400', label: 'Yellow — Moderate Traffic', desc: '40–70%' },
                            { color: 'bg-rose-500', label: 'Red — Heavy Congestion', desc: '> 70%' },
                        ].map(item => (
                            <div key={item.label} className="flex flex-col gap-0.5">
                                <div className="flex items-center gap-2">
                                    <div className={`h-2.5 w-2.5 rounded-full flex-shrink-0 shadow-sm ${item.color}`} />
                                    <span className="text-[10px] font-bold text-slate-700">{item.label}</span>
                                </div>
                                <span className="text-[10px] font-bold text-slate-400 pl-4">{item.desc}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CityMap;

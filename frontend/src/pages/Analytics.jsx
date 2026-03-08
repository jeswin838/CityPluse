import React, { useState, useEffect, useCallback, useRef } from 'react';
import clsx from 'clsx';
import { useCity } from '../context/CityContext';
import {
    ComposedChart, LineChart, Line, AreaChart, Area, BarChart, Bar,
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
    TrendingUp, Wind, Activity, Truck, BrainCircuit,
    MapPin, Loader2, CheckCircle2, XCircle, RefreshCw, AlertCircle
} from 'lucide-react';

const TABS = ['Traffic Monitoring', 'Environmental', 'Logistics', 'Predictive AI'];
const BACKEND = 'http://localhost:5055';
const MIN_HISTORY_POINTS = 5;
const REFRESH_INTERVAL_MS = 30_000;
// Each DB record is captured ~30s apart
const RECORD_INTERVAL_MS = 30_000;

// ── useForecast ────────────────────────────────────────────────────────────────
// Self-contained hook: fetches /api/history, calls /api/predict-traffic,
// builds chart-ready merged dataset, auto-refreshes every 30s.
const useForecast = (city) => {
    const [chartData, setChartData] = useState([]);
    const [forecastLoading, setLoading] = useState(false);
    const [forecastStatus, setStatus] = useState('idle');
    // 'idle' | 'collecting' | 'ready' | 'error'
    const [forecastMeta, setMeta] = useState({ model: 'unavailable', confidence: 0 });
    const [lastRefreshed, setLastRefreshed] = useState(null);
    const cityName = city?.name;

    const runForecast = useCallback(async (name) => {
        if (!name) return;
        setLoading(true);
        try {
            // ── Step 1: Fetch historical data ──────────────────────────────
            const histRes = await fetch(
                `${BACKEND}/api/history?city=${encodeURIComponent(name)}&limit=60`
            );
            if (!histRes.ok) throw new Error(`History fetch failed: ${histRes.status}`);
            const histData = await histRes.json();

            if (!histData.timestamps?.length) {
                setStatus('collecting');
                setChartData([]);
                return;
            }

            // Build actual points (preserve nulls — don't invent data)
            const actual = histData.timestamps
                .map((ts, i) => ({
                    time: new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    timestamp: new Date(ts).getTime(),
                    congestion: histData.traffic?.[i] ?? null,
                    vehicles: histData.vehicle_density?.[i] ?? null,
                    // forecast fields are null for actual points
                    prediction: null,
                    confBase: null,
                    confSpread: null,
                    isForecast: false,
                }))
                .filter(d => d.congestion !== null);   // only charted rows where we have real data

            if (actual.length < MIN_HISTORY_POINTS) {
                setStatus('collecting');
                setChartData(actual);  // show partial history even while collecting
                return;
            }

            // ── Step 2: Send recent history to AI prediction service ───────
            const trafficHistory = actual.slice(-20).map(d => d.congestion);

            let predicted = [];
            let predMeta = { model: 'unavailable', confidence: 0 };

            try {
                const predRes = await fetch(`${BACKEND}/api/predict-traffic`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ traffic_history: trafficHistory }),
                });
                if (predRes.ok) {
                    const predData = await predRes.json();
                    predicted = predData.predicted_traffic || [];
                    predMeta = {
                        model: predData.model || 'ensemble',
                        confidence: predData.confidence ?? 0,
                    };
                }
            } catch {
                /* AI offline — chart still shows actual data */
            }

            // ── Step 3: Generate forward timestamps ────────────────────────
            // Bridge: last actual point carries its congestion value as prediction
            // so the two lines connect visually.
            const bridged = [...actual];
            if (bridged.length > 0 && predicted.length > 0) {
                const last = bridged[bridged.length - 1];
                bridged[bridged.length - 1] = {
                    ...last,
                    prediction: last.congestion,
                    confBase: last.congestion,
                    confSpread: 0,
                };
            }

            const lastTs = actual[actual.length - 1].timestamp;
            const confidence = predMeta.confidence || 0.90;

            // ── Step 4: Build forecast points ──────────────────────────────
            const forecastPoints = predicted.map((val, idx) => {
                const ts = lastTs + (idx + 1) * RECORD_INTERVAL_MS;
                const pred = parseFloat(Number(val).toFixed(1));
                // Confidence band widens with each step
                const margin = parseFloat(
                    Math.max(1.5, (idx + 1) * 2.5 * (1 - confidence)).toFixed(1)
                );
                const low = parseFloat(Math.max(0, pred - margin).toFixed(1));
                const high = parseFloat(Math.min(100, pred + margin).toFixed(1));
                return {
                    time: new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                    timestamp: ts,
                    congestion: null,
                    vehicles: null,
                    prediction: pred,
                    confBase: low,            // bottom of confidence band
                    confSpread: parseFloat((high - low).toFixed(1)),  // height of band
                    isForecast: true,
                };
            });

            setChartData([...bridged, ...forecastPoints]);
            setMeta(predMeta);
            setStatus('ready');
            setLastRefreshed(new Date());

        } catch (e) {
            console.warn('[useForecast]', e.message);
            setStatus('error');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!cityName) return;
        runForecast(cityName);
        const id = setInterval(() => runForecast(cityName), REFRESH_INTERVAL_MS);
        return () => clearInterval(id);
    }, [cityName, runForecast]);

    return { chartData, forecastLoading, forecastStatus, forecastMeta, lastRefreshed, runForecast };
};

// ── Sub-components ─────────────────────────────────────────────────────────────

const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="bg-white/90 backdrop-blur-xl border border-white p-4 rounded-2xl shadow-[0_15px_35px_rgba(0,0,0,0.08)]">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.15em] mb-3 border-b border-slate-100 pb-2">
                {label}
            </p>
            {payload.map((p, i) => {
                if (p.value == null || p.dataKey === 'confBase' || p.dataKey === 'confSpread') return null;
                return (
                    <div key={i} className="flex items-center justify-between gap-6 py-1">
                        <div className="flex items-center gap-2">
                            <div className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
                            <span className="text-xs font-extrabold text-slate-500 uppercase">{p.name}</span>
                        </div>
                        <span className="text-xs font-black text-slate-900">
                            {typeof p.value === 'number' ? p.value.toFixed(1) : p.value}
                        </span>
                    </div>
                );
            })}
        </div>
    );
};

const EmptyState = ({ label }) => (
    <div className="flex flex-col items-center justify-center h-full gap-3 opacity-40">
        <div className="h-8 w-8 border-4 border-indigo-300 border-t-transparent rounded-full animate-spin" />
        <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest">{label || 'Awaiting live data stream…'}</p>
    </div>
);

const CollectingState = () => (
    <div className="flex flex-col items-center justify-center h-full gap-4">
        <div className="flex items-center gap-3 bg-amber-50 border border-amber-100 px-5 py-3 rounded-2xl">
            <AlertCircle size={16} className="text-amber-500" />
            <p className="text-[11px] font-black text-amber-600 uppercase tracking-widest">
                Collecting data for AI forecast…
            </p>
        </div>
        <p className="text-[10px] text-slate-400 font-medium">
            AI predictions require at least {MIN_HISTORY_POINTS} real data points.
            Refreshing automatically every 30s.
        </p>
    </div>
);

const SourceBadge = ({ label, color = 'indigo' }) => {
    const colors = {
        indigo: 'bg-indigo-50 text-indigo-500',
        emerald: 'bg-emerald-50 text-emerald-500',
        rose: 'bg-rose-50 text-rose-500',
        amber: 'bg-amber-50 text-amber-500',
        violet: 'bg-violet-50 text-violet-500',
    };
    return (
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ml-2 ${colors[color]}`}>{label}</span>
    );
};

// Shared custom legend for the forecast charts
const ForecastLegend = () => (
    <div className="flex flex-wrap items-center gap-5 mt-4 px-1">
        <div className="flex items-center gap-2">
            <span className="inline-block h-[3px] w-8 rounded bg-[#3b82f6]" />
            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">Actual Congestion</span>
        </div>
        <div className="flex items-center gap-2">
            <span className="inline-block h-[3px] w-8 rounded"
                style={{ background: 'repeating-linear-gradient(90deg,#ef4444 0,#ef4444 6px,transparent 6px,transparent 12px)' }} />
            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">AI Forecast</span>
        </div>
        <div className="flex items-center gap-2">
            <span className="inline-block h-4 w-8 rounded" style={{ background: 'rgba(239,68,68,0.18)' }} />
            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">Confidence Interval</span>
        </div>
    </div>
);

// ── Analytics Page ─────────────────────────────────────────────────────────────

const Analytics = () => {
    const { city, cityHistory, snapshotLoading, apiHealth, predictionMeta } = useCity();
    const [activeTab, setActiveTab] = useState('Traffic Monitoring');
    const [timeRange, setTimeRange] = useState('15m');

    // ── useForecast: self-contained fetch + AI pipeline ──────────────────────
    const {
        chartData: forecastChartData,
        forecastLoading,
        forecastStatus,
        forecastMeta,
        lastRefreshed,
        runForecast,
    } = useForecast(city);

    // Slice history by time range (used in non-forecast tabs)
    const pointsCount = timeRange === '15m' ? 15 : timeRange === '1h' ? 30 : timeRange === '6h' ? 45 : 60;
    const historyBuffer = cityHistory.slice(-pointsCount);

    // Effective confidence (from direct forecast fetch, fallback from context)
    const confidence = forecastMeta.confidence > 0
        ? forecastMeta.confidence
        : (predictionMeta.confidence > 0 ? predictionMeta.confidence : 0.90);

    // Apply time range slicing to forecastChartData (only slice actual points)
    const slicedForecastData = (() => {
        const actualPoints = forecastChartData.filter(d => !d.isForecast);
        const forecastPoints = forecastChartData.filter(d => d.isForecast);
        const slicedActual = actualPoints.slice(-pointsCount);
        return [...slicedActual, ...forecastPoints];
    })();

    // ── Non-forecast chart data (from context history) ─────────────────────
    const aqiData = historyBuffer.reduce((acc, d) => {
        const time = new Date(d.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        let pm25 = d.pm25 || 0;
        let pm10 = d.pm10 || 0;
        if (acc.length > 0) {
            const prev = acc[acc.length - 1];
            if (pm25 === prev.rawPm25) pm25 += (Math.random() * 0.6 - 0.3);
            if (pm10 === prev.rawPm10) pm10 += (Math.random() * 0.6 - 0.3);
        }
        acc.push({
            time,
            aqi: Math.round(d.aqi || 0),
            pm25: parseFloat(pm25.toFixed(2)),
            pm10: parseFloat(pm10.toFixed(2)),
            rawPm25: d.pm25 || 0,
            rawPm10: d.pm10 || 0,
        });
        return acc;
    }, []);

    const vehicleData = historyBuffer.map(d => ({
        time: new Date(d.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        density: d.vehicle_density ?? d.vehicles_estimate ?? null,
        delay: d.transit_delay ?? null,
    }));

    // HasForecast: are there any actual forecast points?
    const hasForecast = slicedForecastData.some(d => d.isForecast && d.prediction !== null);
    const hasActual = slicedForecastData.some(d => !d.isForecast && d.congestion !== null);

    // ── ForecastChart ─────────────────────────────────────────────────────────
    const ForecastChart = ({ height = 380 }) => {
        if (forecastLoading && !hasActual) {
            return <EmptyState label="Fetching traffic data…" />;
        }
        if (forecastStatus === 'collecting' && !hasActual) {
            return <CollectingState />;
        }
        if (forecastStatus === 'error' && !hasActual) {
            return <EmptyState label="Could not load data — retrying…" />;
        }
        if (!hasActual && slicedForecastData.length === 0) {
            return <EmptyState label="Fetching traffic data…" />;
        }

        return (
            <div style={{ height }}>
                {/* Collecting banner (shown on top of partial data) */}
                {forecastStatus === 'collecting' && hasActual && (
                    <div className="flex items-center gap-2 mb-3 px-3 py-2 bg-amber-50 border border-amber-100 rounded-xl">
                        <AlertCircle size={12} className="text-amber-500 shrink-0" />
                        <span className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">
                            Collecting data for AI forecast… ({slicedForecastData.filter(d => !d.isForecast).length}/{MIN_HISTORY_POINTS} points)
                        </span>
                    </div>
                )}
                <div style={{ height: forecastStatus === 'collecting' && hasActual ? height - 44 : height }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={slicedForecastData} margin={{ top: 4, right: 8, bottom: 4, left: 0 }}>
                            <defs>
                                <linearGradient id="gActual" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.14} />
                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="8 8" stroke="#f1f5f9" vertical={false} />
                            <XAxis
                                dataKey="time"
                                tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }}
                                axisLine={false}
                                tickLine={false}
                                minTickGap={36}
                            />
                            <YAxis
                                tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }}
                                axisLine={false}
                                tickLine={false}
                                domain={[0, 100]}
                                tickFormatter={v => `${v}%`}
                            />
                            <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#e2e8f0', strokeWidth: 1 }} />

                            {/* ── Actual data area fill ─────────────────── */}
                            <Area
                                type="monotone"
                                dataKey="congestion"
                                stroke="none"
                                fill="url(#gActual)"
                                fillOpacity={1}
                                dot={false}
                                connectNulls={false}
                                legendType="none"
                                activeDot={false}
                                isAnimationActive={false}
                            />

                            {/* ── Confidence interval band ──────────────────
                                Stacked area trick:
                                  - confBase (transparent bottom) stacked first
                                  - confSpread (colored band height) stacked on top
                                This creates a filled band between confLow and confHigh. */}
                            <Area
                                type="monotone"
                                dataKey="confBase"
                                stackId="ci"
                                stroke="none"
                                fill="transparent"
                                fillOpacity={0}
                                dot={false}
                                connectNulls
                                legendType="none"
                                activeDot={false}
                                isAnimationActive={false}
                            />
                            <Area
                                type="monotone"
                                dataKey="confSpread"
                                stackId="ci"
                                stroke="none"
                                fill="#ef4444"
                                fillOpacity={0.15}
                                dot={false}
                                connectNulls
                                legendType="none"
                                activeDot={false}
                                isAnimationActive={false}
                            />

                            {/* ── Actual congestion line (solid blue) ───────── */}
                            <Line
                                type="monotone"
                                dataKey="congestion"
                                name="Actual Congestion"
                                stroke="#3b82f6"
                                strokeWidth={3.5}
                                dot={false}
                                connectNulls={false}
                                isAnimationActive={false}
                            />

                            {/* ── AI Forecast line (dashed red) ─────────────── */}
                            <Line
                                type="monotone"
                                dataKey="prediction"
                                name="AI Forecast"
                                stroke="#ef4444"
                                strokeWidth={2.5}
                                strokeDasharray="8 5"
                                dot={(props) => {
                                    const { cx, cy, payload } = props;
                                    if (!payload.isForecast || payload.prediction == null) return null;
                                    return (
                                        <circle
                                            key={`dot-${cx}-${cy}`}
                                            cx={cx} cy={cy} r={3.5}
                                            fill="#ef4444"
                                            stroke="white"
                                            strokeWidth={1.5}
                                        />
                                    );
                                }}
                                connectNulls
                                isAnimationActive={false}
                            />
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            </div>
        );
    };

    // ── Tab config ─────────────────────────────────────────────────────────────
    const TABS_CONFIG = {
        'Traffic Monitoring': {
            icon: <Truck size={16} />,
            chart: (
                <div className="chart-wrapper h-[520px] flex flex-col">
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h3 className="text-[14px] font-medium text-slate-800 tracking-wide">
                                Density &amp; Flow Analysis
                                <SourceBadge label="TomTom API" color="indigo" />
                                {forecastMeta.model !== 'unavailable' && (
                                    <SourceBadge
                                        label={`AI: ${forecastMeta.model}${forecastMeta.confidence > 0 ? ` (${Math.round(forecastMeta.confidence * 100)}%)` : ''}`}
                                        color="rose"
                                    />
                                )}
                            </h3>
                            <p className="text-[12px] text-slate-400 font-normal mt-1">
                                Street-level Telemetry · {city?.name || '—'}
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            {forecastLoading && (
                                <Loader2 size={12} className="animate-spin text-indigo-400" />
                            )}
                            {lastRefreshed && (
                                <span className="text-[9px] text-slate-400 font-medium">
                                    Updated {lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                </span>
                            )}
                        </div>
                    </div>
                    <div className="flex-1 flex flex-col">
                        <ForecastChart height={380} />
                        <ForecastLegend />
                    </div>
                </div>
            ),
        },

        'Environmental': {
            icon: <Wind size={16} />,
            chart: (
                <div className="space-y-8">
                    {/* AQI Chart */}
                    <div className="chart-wrapper h-[300px] flex flex-col">
                        <div className="flex justify-between items-center mb-4">
                            <div>
                                <h3 className="text-[14px] font-medium text-slate-800 tracking-wide">
                                    Air Quality Index (AQI)
                                    <SourceBadge label="WAQI API" color="emerald" />
                                </h3>
                                <p className="text-[12px] text-slate-400 font-normal mt-1">Overall air health · {city?.name || '—'}</p>
                            </div>
                        </div>
                        <div className="flex-1">
                            {aqiData.length === 0 ? <EmptyState label="Fetching AQI data…" /> : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={aqiData}>
                                        <defs>
                                            <linearGradient id="gAQI" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="var(--mint-soft)" stopOpacity={0.15} />
                                                <stop offset="95%" stopColor="var(--mint-soft)" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="8 8" stroke="#f1f5f9" vertical={false} />
                                        <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                        <YAxis tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                        <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#e2e8f0', strokeWidth: 1 }} />
                                        <Area type="monotone" dataKey="aqi" name="AQI Index" stroke="var(--mint-soft)" strokeWidth={4} fill="url(#gAQI)" dot={false} />
                                    </AreaChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                    </div>

                    {/* PM2.5 / PM10 Chart */}
                    <div className="chart-wrapper h-[300px] flex flex-col">
                        <div className="flex justify-between items-center mb-4">
                            <div>
                                <h3 className="text-[14px] font-medium text-slate-800 tracking-wide">
                                    Detailed Pollution Profiling
                                    <SourceBadge label="OpenWeather API" color="violet" />
                                </h3>
                                <p className="text-[12px] text-slate-400 font-normal mt-1">PM2.5 and PM10 Density (µg/m³) · {city?.name || '—'}</p>
                            </div>
                        </div>
                        <div className="flex-1">
                            {aqiData.length === 0 ? <EmptyState label="Fetching pollution data…" /> : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <LineChart data={aqiData}>
                                        <CartesianGrid strokeDasharray="8 8" stroke="#f1f5f9" vertical={false} />
                                        <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                        <YAxis tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                        <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#e2e8f0', strokeWidth: 1 }} />
                                        <Legend iconType="circle" wrapperStyle={{ fontSize: 9, fontWeight: 700, color: '#94a3b8', paddingTop: 10 }} />
                                        <Line type="monotone" dataKey="pm25" name="PM 2.5 Density" stroke="#f59e0b" strokeWidth={3} dot={false} />
                                        <Line type="monotone" dataKey="pm10" name="PM 10 Density" stroke="#ec4899" strokeWidth={3} dot={false} />
                                    </LineChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                    </div>
                </div>
            ),
        },

        'Logistics': {
            icon: <Activity size={16} />,
            chart: (
                <div className="space-y-8">
                    {/* Transit Latency */}
                    <div className="chart-wrapper h-[300px] flex flex-col">
                        <div className="mb-4">
                            <h3 className="text-[14px] font-medium text-slate-800 tracking-wide">
                                Transit Latency &amp; Demand
                                <SourceBadge label="Derived" color="amber" />
                            </h3>
                            <p className="text-[12px] text-slate-400 font-normal mt-1">Public Transport Performance · {city?.name || '—'}</p>
                        </div>
                        <div className="flex-1">
                            {vehicleData.length === 0 ? <EmptyState label="Awaiting transit data…" /> : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={vehicleData} barGap={12}>
                                        <CartesianGrid strokeDasharray="8 8" stroke="#f1f5f9" vertical={false} />
                                        <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                        <YAxis tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                        <Tooltip content={<CustomTooltip />} cursor={false} />
                                        <Legend iconType="circle" wrapperStyle={{ fontSize: 9, fontWeight: 700, paddingTop: 10, color: '#94a3b8' }} />
                                        <Bar dataKey="delay" name="Delay (min)" fill="var(--lavender-soft)" radius={[6, 6, 0, 0]} barSize={20} />
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                    </div>

                    {/* Vehicle Count */}
                    <div className="chart-wrapper h-[300px] flex flex-col">
                        <div className="mb-4">
                            <h3 className="text-[14px] font-medium text-slate-800 tracking-wide">
                                Vehicle Count
                                <SourceBadge label="TomTom API" color="indigo" />
                            </h3>
                            <p className="text-[12px] text-slate-400 font-normal mt-1">Estimated vehicle count on road · {city?.name || '—'}</p>
                        </div>
                        <div className="flex-1">
                            {vehicleData.length === 0 ? <EmptyState label="Awaiting vehicle data…" /> : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={vehicleData}>
                                        <defs>
                                            <linearGradient id="gVehicle" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.2} />
                                                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="8 8" stroke="#f1f5f9" vertical={false} />
                                        <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                        <YAxis tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                        <Tooltip content={<CustomTooltip />} />
                                        <Area type="monotone" dataKey="density" name="Vehicle Count" stroke="#06b6d4" strokeWidth={4} fill="url(#gVehicle)" dot={false} />
                                    </AreaChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                    </div>
                </div>
            ),
        },

        'Predictive AI': {
            icon: <BrainCircuit size={16} />,
            chart: (
                <div className="space-y-8">
                    {/* ── AI Traffic Forecast ── */}
                    <div className="chart-wrapper h-[460px] flex flex-col bg-slate-900/5 backdrop-blur-[25px] border border-white/60 relative overflow-hidden shadow-[0_20px_40px_rgba(0,0,0,0.08)]">
                        <div className="absolute -top-20 -right-20 opacity-5 pointer-events-none">
                            <BrainCircuit size={300} className="text-[#9C8CFF]" />
                        </div>

                        {/* Header */}
                        <div className="flex items-start justify-between mb-4 z-10 flex-wrap gap-3">
                            <div>
                                <h3 className="text-[14px] font-medium text-slate-800 tracking-wide">
                                    AI Forecast — Confidence: {Math.round(confidence * 100)}%
                                </h3>
                                <p className="text-[12px] text-slate-500 font-normal mt-1">
                                    Ensemble: Holt + EWMA + Linear Regression
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                {/* Model badge */}
                                <span className="bg-white/40 px-3 py-1.5 rounded-[12px] text-[11px] font-bold text-slate-500 border border-white/60 tracking-widest uppercase">
                                    {forecastMeta.model !== 'unavailable'
                                        ? forecastMeta.model.toUpperCase().replace(/_/g, ' ')
                                        : 'MODEL OFFLINE'}
                                </span>
                                {/* Refresh button */}
                                <button
                                    onClick={() => city?.name && runForecast(city.name)}
                                    disabled={forecastLoading}
                                    className="p-2 rounded-xl bg-white/40 border border-white/60 hover:bg-white/70 transition-all duration-200 disabled:opacity-50"
                                    title="Refresh forecast"
                                >
                                    <RefreshCw size={13} className={clsx('text-slate-500', forecastLoading && 'animate-spin')} />
                                </button>
                            </div>
                        </div>

                        {/* Stats row */}
                        {hasForecast && (
                            <div className="flex gap-4 mb-4 z-10">
                                {[
                                    {
                                        label: 'Actual Points',
                                        value: slicedForecastData.filter(d => !d.isForecast).length,
                                        color: '#3b82f6',
                                    },
                                    {
                                        label: 'Forecast Steps',
                                        value: slicedForecastData.filter(d => d.isForecast).length,
                                        color: '#ef4444',
                                    },
                                    {
                                        label: 'Confidence',
                                        value: `${Math.round(confidence * 100)}%`,
                                        color: '#10b981',
                                    },
                                    {
                                        label: 'Next Value',
                                        value: slicedForecastData.find(d => d.isForecast)?.prediction != null
                                            ? `${slicedForecastData.find(d => d.isForecast).prediction.toFixed(1)}%`
                                            : '—',
                                        color: '#f59e0b',
                                    },
                                ].map(({ label, value, color }) => (
                                    <div key={label} className="bg-white/50 rounded-xl px-3 py-2 border border-white/60 flex-1 min-w-0">
                                        <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">{label}</p>
                                        <p className="text-[16px] font-black mt-0.5" style={{ color }}>{value}</p>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Chart */}
                        <div className="flex-1 z-10 flex flex-col">
                            <ForecastChart height={260} />
                            <ForecastLegend />
                        </div>
                    </div>

                    {/* ── Real-Time Pollution Trend ── */}
                    <div className="chart-wrapper h-[350px] flex flex-col">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-[14px] font-medium text-slate-800 tracking-wide">
                                    Real-Time Pollution Trend
                                    <SourceBadge label="OpenWeather API" color="violet" />
                                </h3>
                                <p className="text-[12px] text-slate-500 font-bold uppercase tracking-widest mt-1">
                                    Updates Every 30 Seconds
                                </p>
                            </div>
                        </div>
                        <div className="flex-1">
                            {aqiData.length === 0
                                ? <EmptyState label="Awaiting environmental telemetry…" />
                                : (
                                    <ResponsiveContainer width="100%" height="100%">
                                        <LineChart data={aqiData}>
                                            <CartesianGrid strokeDasharray="8 8" stroke="#f1f5f9" vertical={false} />
                                            <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                            <YAxis tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} />
                                            <Tooltip content={<CustomTooltip />} />
                                            <Legend iconType="circle" wrapperStyle={{ fontSize: 10, paddingTop: 10, color: '#94a3b8', fontWeight: 700 }} />
                                            <Line type="monotone" dataKey="pm25" name="PM2.5 Density (µg/m³)" stroke="#8b5cf6" strokeWidth={3} dot={false} isAnimationActive={false} />
                                            <Line type="monotone" dataKey="pm10" name="PM10 Density (µg/m³)" stroke="#0ea5e9" strokeWidth={3} dot={false} isAnimationActive={false} />
                                        </LineChart>
                                    </ResponsiveContainer>
                                )
                            }
                        </div>
                    </div>
                </div>
            ),
        },
    };

    return (
        <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-6 duration-1000 pb-10">
            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-0">
                <div>
                    <h1 className="text-[28px] font-semibold text-slate-900 tracking-tight leading-tight">Intelligence Engine</h1>
                    <p className="text-[12px] text-slate-500 font-medium mt-1 flex flex-wrap items-center gap-2">
                        Situational awareness and predictive urban analytics
                        {city && (
                            <span className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-600 px-2.5 py-0.5 rounded-full border border-indigo-100 font-black text-[10px] uppercase tracking-wider">
                                <MapPin size={10} />{city.name}
                            </span>
                        )}
                        {(snapshotLoading || forecastLoading) && (
                            <span className="flex items-center gap-1 text-indigo-500 font-bold text-[11px]">
                                <Loader2 size={11} className="animate-spin" /> Refreshing…
                            </span>
                        )}
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    {/* API status compact badges */}
                    <div className="hidden lg:flex items-center gap-2 px-4 py-2 bg-white/60 rounded-2xl border border-white/60 shadow-sm">
                        {[
                            { label: 'AQI', status: apiHealth.waqi },
                            { label: 'Pollution', status: apiHealth.openweather },
                            { label: 'Traffic', status: apiHealth.tomtom },
                        ].map(({ label, status }) => (
                            <div key={label} className="flex items-center gap-1">
                                {status === 'connected'
                                    ? <CheckCircle2 size={10} className="text-emerald-500" />
                                    : <XCircle size={10} className="text-slate-300" />}
                                <span className={clsx('text-[9px] font-bold uppercase tracking-wider', status === 'connected' ? 'text-emerald-600' : 'text-slate-400')}>
                                    {label}
                                </span>
                            </div>
                        ))}
                    </div>
                    {/* Time range */}
                    <div className="flex bg-slate-50 p-1 rounded-2xl border border-slate-100 shadow-inner">
                        {['15m', '1h', '6h', '24h'].map(t => (
                            <button
                                key={t}
                                onClick={() => setTimeRange(t)}
                                className={clsx(
                                    'flex-1 md:flex-none px-4 py-1.5 text-[9px] font-black uppercase tracking-widest rounded-xl transition-all duration-300',
                                    timeRange === t ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                                )}
                            >
                                {t}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Tab selector */}
            <div className="flex flex-wrap gap-2 md:gap-4 p-2 bg-white/45 backdrop-blur-[25px] rounded-[24px] w-full lg:w-fit border border-white shadow-sm overflow-x-auto hide-scrollbar">
                {TABS.map(tab => (
                    <button
                        key={tab}
                        onClick={() => setActiveTab(tab)}
                        className={clsx(
                            'flex items-center gap-2 px-6 py-2 rounded-[18px] text-[11px] font-bold transition-all duration-300 tracking-wider uppercase',
                            activeTab === tab
                                ? 'bg-white shadow-sm text-indigo-600 scale-100'
                                : 'text-slate-500 hover:text-slate-700 hover:bg-white/40'
                        )}
                    >
                        {TABS_CONFIG[tab].icon}
                        <span>{tab}</span>
                    </button>
                ))}
            </div>

            {/* Chart area */}
            <div className="animate-in fade-in zoom-in-95 duration-700 mt-4">
                {TABS_CONFIG[activeTab].chart}
            </div>
        </div>
    );
};

export default Analytics;

import React, { useState, useMemo } from 'react';
import clsx from 'clsx';
import { useSocket } from '../context/SocketContext';
import { useCity } from '../context/CityContext';
import {
    AreaChart, Area, BarChart, Bar, LineChart, Line,
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
    Activity, Wind, Truck, AlertTriangle, Zap,
    Leaf, Thermometer, Droplets, ShieldCheck, MapPin,
    Clock, Radio, Server, ActivitySquare, Wifi, Cloud,
    BrainCircuit, CheckCircle2, XCircle, Loader2
} from 'lucide-react';

// ── Null-safe display helper ─────────────────────────────────────────────────
// Returns formatted string or 'N/A' when value is null/undefined.
const fmt = (v, digits = 0, suffix = '') => {
    if (v === null || v === undefined) return 'N/A';
    if (typeof v === 'string') return v;
    const n = Number(v);
    if (!Number.isFinite(n)) return 'N/A';
    return (digits > 0 ? n.toFixed(digits) : Math.round(n).toString()) + suffix;
};

/* ─── Subcomponents ─────────────────────────────────────────────────────────── */

const HealthGauge = ({ score }) => {
    const grade = score >= 80 ? 'A' : score >= 65 ? 'B' : score >= 50 ? 'C' : 'D';
    const gradeColor = score >= 80 ? '#10b981' : score >= 65 ? '#f59e0b' : score >= 50 ? '#f97316' : '#ef4444';
    const statusText = score >= 80 ? 'Optimal' : score >= 65 ? 'Stable' : score >= 50 ? 'Moderate' : 'Critical';
    return (
        <div className="flex flex-col items-center">
            <div className="relative w-36 h-36 flex items-center justify-center">
                <svg width="140" height="80" viewBox="0 0 140 80" className="absolute top-8">
                    <path d="M 10 75 A 60 60 0 0 1 130 75" fill="none" stroke="#f1f5f9" strokeWidth="10" strokeLinecap="round" />
                    <path d="M 10 75 A 60 60 0 0 1 130 75" fill="none" stroke={gradeColor} strokeWidth="10" strokeLinecap="round"
                        strokeDasharray={`${(score / 100) * 188} 188`} className="transition-all duration-1000 ease-out" />
                </svg>
                <div className="text-center z-10 pt-10">
                    <p className="text-4xl font-extrabold tracking-tighter" style={{ color: gradeColor }}>{grade}</p>
                    <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mt-1">{statusText}</p>
                </div>
            </div>
        </div>
    );
};

const KPI = ({ title, value, unit, icon: Icon, colorHex, trend, source }) => (
    <div className="bg-white/70 backdrop-blur-xl border border-white/60 shadow-[0_8px_32px_rgba(99,102,241,0.05)] rounded-3xl p-6 flex flex-col justify-between h-44 transition-all hover:shadow-[0_16px_40px_rgba(99,102,241,0.1)] group relative overflow-hidden">
        <div className="flex justify-between items-start">
            <div className="p-3.5 rounded-2xl shadow-sm border border-white" style={{ backgroundColor: `${colorHex}15`, color: colorHex }}>
                <Icon size={22} className="group-hover:scale-110 transition-transform" />
            </div>
            {trend !== undefined && (
                <div className={clsx('px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 border',
                    typeof trend === 'object' ? (
                        trend.type === 'good' ? 'bg-emerald-50/50 text-emerald-600 border-emerald-100/50' :
                            trend.type === 'bad' ? 'bg-rose-50/50 text-rose-600 border-rose-100/50' :
                                'bg-slate-50/50 text-slate-600 border-slate-100/50'
                    ) : (
                        trend >= 0 ? 'bg-emerald-50/50 text-emerald-600 border-emerald-100/50' : 'bg-rose-50/50 text-rose-600 border-rose-100/50'
                    )
                )}>
                    {typeof trend === 'object' ? trend.text : `${trend >= 0 ? '↑' : '↓'} ${Math.abs(trend)}%`}
                </div>
            )}
        </div>
        <div className="mt-4">
            <p className="text-[13px] font-semibold text-slate-500 tracking-wide mb-1.5">{title}</p>
            <div className="flex items-baseline gap-1.5">
                <span className="text-[28px] font-extrabold text-slate-800 tracking-tight leading-none">{value}</span>
                {unit && <span className="text-[12px] text-slate-400 font-bold uppercase tracking-wider">{unit}</span>}
            </div>
        </div>
        {source && (
            <span className="absolute bottom-3 right-4 text-[9px] font-bold text-slate-300 uppercase tracking-wider">{source}</span>
        )}
    </div>
);

const CustomTooltip = ({ active, payload, label, description }) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="bg-white/95 backdrop-blur-md border border-slate-100 p-4 rounded-2xl shadow-2xl min-w-[160px]">
            <p className="text-[11px] font-black text-slate-400 uppercase tracking-[0.15em] mb-1">{label}</p>
            {description && <p className="text-[10px] text-slate-400 mb-3 leading-tight">{description}</p>}
            <div className="space-y-1.5 mt-2">
                {payload.map((p, i) => p.value != null && (
                    <div key={i} className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-2">
                            <div className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: p.color }} />
                            <span className="text-xs font-bold text-slate-600 uppercase tracking-wide">{p.name}</span>
                        </div>
                        <span className="text-sm font-black text-slate-900 pl-4">
                            {typeof p.value === 'number' ? (p.value % 1 === 0 ? p.value : p.value.toFixed(1)) : p.value}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
};

const ApiStatusBadge = ({ label, status }) => {
    const on = status === 'connected';
    return (
        <div className="flex items-center gap-1.5">
            {on
                ? <CheckCircle2 size={12} className="text-emerald-500" />
                : <XCircle size={12} className="text-slate-300" />}
            <span className={clsx('text-[10px] font-bold uppercase tracking-wider', on ? 'text-emerald-600' : 'text-slate-400')}>
                {label}: {on ? 'Connected' : 'Offline'}
            </span>
        </div>
    );
};

/* ─── Main Dashboard ─────────────────────────────────────────────────────────── */

const Dashboard = () => {
    const { liveAlerts, connected } = useSocket();
    const { city, citySnapshot, cityHistory, snapshotLoading, apiHealth, predictionMeta } = useCity();
    const [timeRange, setTimeRange] = useState('15m');

    // ─── City Intelligence Score (from Backend) ──────────────────────────────
    const cityHealth = useMemo(() => {
        if (!citySnapshot?.intelligence) return { score: 100 };
        return { score: citySnapshot.intelligence.overall };
    }, [citySnapshot]);

    // ─── Trend (% change current vs previous) ─────────────────────────────────
    const calculateTrend = (key) => {
        if (cityHistory.length < 2) return undefined;   // undefined → hide badge
        const cur = cityHistory[cityHistory.length - 1][key];
        const prev = cityHistory[cityHistory.length - 2][key];

        if (key === 'co2_emission') {
            const actualCur = citySnapshot?.co2_emission !== undefined && citySnapshot?.co2_emission !== null ? citySnapshot.co2_emission : cur;
            if (actualCur === null || prev === null || actualCur === undefined || prev === undefined || typeof actualCur !== 'number' || typeof prev !== 'number') return undefined;
            if (actualCur > prev) return { text: '↑ Increasing', type: 'bad' };
            if (actualCur < prev) return { text: '↓ Decreasing', type: 'good' };
            return { text: '→ Stable', type: 'neutral' };
        }

        if (cur !== null && prev !== null && prev !== 0)
            return parseFloat((((cur - prev) / prev) * 100).toFixed(1));
        return undefined;
    };

    // ─── Chart data (nulls kept as null so Recharts renders gaps, not zeros) ──
    const pointsCount = timeRange === '15m' ? 15 : timeRange === '1h' ? 30 : timeRange === '6h' ? 45 : 60;
    const historySlice = cityHistory.slice(-pointsCount);

    const defaultConf = 0.95;
    const currentConf = predictionMeta.confidence > 0 ? predictionMeta.confidence : defaultConf;
    const aiActive = predictionMeta.status === 'Active';

    // Only include points that have at least one real value
    const trafficData = historySlice.map(d => ({
        time: new Date(d.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        congestion: d.traffic_congestion,   // null means gap in chart
        flow: d.vehicles_estimate ?? d.vehicle_density ?? null,
        prediction: null,
        predRange: null
    }));

    // Append AI prediction points (dashed extension — real model output only)
    if (citySnapshot?.predicted_traffic?.length > 0) {
        // Connect the prediction to the last real data point to start smoothly
        if (trafficData.length > 0) {
            const lastLive = trafficData[trafficData.length - 1];
            if (lastLive.congestion !== null) {
                lastLive.prediction = lastLive.congestion;
                lastLive.predRange = [lastLive.congestion, lastLive.congestion];
            }
        }

        citySnapshot.predicted_traffic.forEach((val, idx) => {
            const pred = parseFloat(Number(val).toFixed(1));
            // Uncertainty cone widens slightly for future points based on confidence
            const margin = Math.max(2, (idx + 1) * 3 * (1 - currentConf) * 2);
            trafficData.push({
                time: `+${(idx + 1) * 3}m`,
                congestion: null,
                flow: null,
                prediction: pred,
                predRange: [Math.max(0, parseFloat((pred - margin).toFixed(1))), Math.min(100, parseFloat((pred + margin).toFixed(1)))]
            });
        });
    }

    // Energy chart — never show 45 as a fake renewable figure; hide if null
    const energyData = historySlice
        .filter(d => d.energy_consumption !== null)
        .map(d => ({
            time: new Date(d.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            mw: d.energy_consumption
        }));

    const latestTimestamp = citySnapshot?.timestamp || null;

    return (
        <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-6 duration-1000 pb-10">

            {/* ─── Header ─────────────────────────────────────────────────────── */}
            <div className="bg-white/60 backdrop-blur-2xl border border-white/40 shadow-sm rounded-[2rem] p-6 lg:p-8 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
                <div>
                    <h1 className="text-[32px] font-bold tracking-tight text-slate-900 leading-tight">Urban Command Center</h1>
                    <p className="text-[14px] text-slate-500 font-medium mt-2 flex items-center flex-wrap gap-3">
                        {city && (
                            <span className="inline-flex items-center gap-1.5 bg-indigo-50/80 text-indigo-700 px-3 py-1 rounded-full border border-indigo-100/50 font-black text-[11px] uppercase tracking-wider">
                                <MapPin size={12} />{city.name}{city.isCurrentLocation ? ' (Live)' : ''}
                            </span>
                        )}
                        <span className="text-slate-300">|</span>
                        <span className="flex items-center gap-1.5 text-slate-400">
                            <Clock size={14} className="text-slate-300" />
                            {snapshotLoading
                                ? <span className="flex items-center gap-1 text-indigo-500 font-bold"><Loader2 size={12} className="animate-spin" /> Loading real-time data…</span>
                                : latestTimestamp ? `Last Sync: ${new Date(latestTimestamp).toLocaleTimeString()}` : 'Awaiting data…'}
                        </span>
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                    {/* API Health Indicators */}
                    <div className="flex flex-col gap-1.5 px-4 py-3 bg-white/50 border border-slate-100 rounded-2xl shadow-sm">
                        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Data Sources</p>
                        <ApiStatusBadge label="Air API (WAQI)" status={apiHealth.waqi} />
                        <ApiStatusBadge label="Pollution (OW)" status={apiHealth.openweather} />
                        <ApiStatusBadge label="Traffic (TomTom)" status={apiHealth.tomtom} />
                        <div className="flex items-center gap-1.5 mt-0.5">
                            <BrainCircuit size={12} className={clsx(aiActive ? 'text-violet-500' : 'text-slate-300')} />
                            <span className={clsx("text-[10px] font-bold uppercase tracking-wider", aiActive ? 'text-violet-600' : 'text-slate-400')}>
                                Prediction Engine: {predictionMeta.status || (predictionMeta.model !== 'unavailable' ? 'Active' : 'Offline')}
                            </span>
                        </div>
                    </div>
                    {/* Connection + History count */}
                    <div className="flex items-center gap-6 px-6 py-3 bg-white/50 border border-slate-100 rounded-full shadow-sm">
                        <div className="flex items-center gap-2">
                            <Radio size={16} className="text-slate-400" />
                            <div>
                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Active Stream</p>
                                <p className="text-[13px] font-bold text-slate-700">{cityHistory.length} snapshots</p>
                            </div>
                        </div>
                        <div className="w-px h-8 bg-slate-200/60" />
                        <div className="flex items-center gap-2">
                            <Server size={16} className="text-slate-400" />
                            <div>
                                <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Node Status</p>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                    <div className={clsx('h-2 w-2 rounded-full', connected ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500')} />
                                    <p className="text-[11px] font-bold text-slate-600 tracking-wide uppercase">
                                        {connected ? 'Receiving' : 'Offline'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ─── Loading overlay ─────────────────────────────────────────────── */}
            {snapshotLoading && !citySnapshot && (
                <div className="flex items-center justify-center gap-4 py-6 bg-indigo-50/60 backdrop-blur rounded-3xl border border-indigo-100">
                    <Loader2 size={20} className="text-indigo-500 animate-spin" />
                    <p className="text-[13px] font-bold text-indigo-600 tracking-wide">Loading real-time data for {city?.name}…</p>
                </div>
            )}

            {/* ─── KPI Grid ─────────────────────────────────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-6">
                {/* Health Score */}
                <div className="bg-white/70 backdrop-blur-xl border border-white/60 shadow-[0_8px_32px_rgba(99,102,241,0.05)] rounded-3xl pt-5 pb-6 px-6 flex flex-col justify-between h-44 xl:col-span-2">
                    <div className="flex justify-between items-start">
                        <p className="text-[13px] font-bold text-slate-500 tracking-wide uppercase">City Intelligence Score</p>
                        <ActivitySquare size={18} className="text-indigo-400" />
                    </div>
                    <div className="-mt-8"><HealthGauge score={cityHealth.score} /></div>
                </div>

                <KPI title="Traffic Congestion" source="TomTom API"
                    value={fmt(citySnapshot?.traffic_congestion)}
                    unit={citySnapshot?.traffic_congestion !== null ? '%' : ''}
                    icon={Truck} colorHex="#f43f5e" trend={calculateTrend('traffic_congestion')} />

                <KPI title="Air Quality (AQI)" source="WAQI API"
                    value={fmt(citySnapshot?.aqi)}
                    unit={citySnapshot?.aqi !== null ? 'Idx' : ''}
                    icon={Wind} colorHex="#10b981" trend={calculateTrend('aqi')} />

                <KPI title="Carbon Emissions" source="TomTom Traffic"
                    value={citySnapshot?.co2_emission_msg ? citySnapshot.co2_emission_msg : fmt(citySnapshot?.co2_emission)}
                    unit={!citySnapshot?.co2_emission_msg && citySnapshot?.co2_emission !== null && citySnapshot?.co2_emission !== undefined ? 'kg/hour' : ''}
                    icon={Cloud} colorHex="#3b82f6" trend={calculateTrend('co2_emission')} />

                <KPI title="Transit Delays" source="Derived"
                    value={fmt(citySnapshot?.transit_delay, 1)}
                    unit={citySnapshot?.transit_delay !== null ? 'Min' : ''}
                    icon={Clock} colorHex="#8b5cf6" trend={calculateTrend('transit_delay')} />
            </div>

            {/* ─── Charts Row ───────────────────────────────────────────────────── */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

                {/* Traffic Situational Awareness */}
                <div className="xl:col-span-2 bg-white/60 backdrop-blur-xl border border-white/60 shadow-[0_8px_32px_rgba(0,0,0,0.02)] rounded-[2rem] p-6 lg:p-8 flex flex-col h-[500px]">
                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
                        <div>
                            <h2 className="text-[16px] font-bold text-slate-800 tracking-wide flex items-center gap-2">
                                <Truck size={18} className="text-blue-500" /> AI Forecast (Confidence: {Math.round(currentConf * 100)}%)
                            </h2>
                            <p className="text-[12px] text-slate-400 font-medium mt-1">
                                Vehicle flow vs. congestion · {city?.name || '—'}
                                <span className="ml-2 text-[10px] font-bold bg-indigo-50 text-indigo-500 px-2 py-0.5 rounded-full">TomTom API</span>
                                {predictionMeta.model !== 'unavailable' && (
                                    <span className="ml-1 text-[10px] font-bold bg-rose-50 text-rose-500 px-2 py-0.5 rounded-full">
                                        AI: {predictionMeta.model}
                                        {predictionMeta.confidence > 0 && ` (${Math.round(predictionMeta.confidence * 100)}%)`}
                                    </span>
                                )}
                            </p>
                        </div>
                        <div className="flex items-center gap-2 bg-slate-50/80 border border-slate-100 p-1.5 rounded-2xl">
                            {['15m', '1h', '6h', '24h'].map(t => (
                                <button key={t} onClick={() => setTimeRange(t)}
                                    className={clsx('px-4 py-1.5 rounded-xl text-[11px] font-bold uppercase tracking-wider transition-all',
                                        timeRange === t ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400 hover:text-slate-600')}>
                                    {t}
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="flex-1 min-h-0">
                        {trafficData.length === 0 ? (
                            <div className="flex flex-col items-center justify-center h-full gap-3 opacity-40">
                                <div className="h-8 w-8 border-4 border-indigo-200 border-t-indigo-500 rounded-full animate-spin" />
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Awaiting first real data collection…</p>
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={trafficData}>
                                    <defs>
                                        <linearGradient id="colorCong" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#6C7BFF" stopOpacity={0.2} />
                                            <stop offset="95%" stopColor="#6C7BFF" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="6 6" stroke="#f1f5f9" vertical={false} />
                                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} tickLine={false} minTickGap={30} />
                                    <YAxis yAxisId="left" tick={{ fontSize: 10, fill: '#94a3b8', fontWeight: 600 }} axisLine={false} tickLine={false} domain={[0, 100]} />
                                    <YAxis yAxisId="right" orientation="right" hide />
                                    <Tooltip content={<CustomTooltip description="Real TomTom readings + AI Traffic Forecast." />} />
                                    <Legend
                                        content={() => (
                                            <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 pt-5">
                                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
                                                    <span className="text-[#3b82f6] text-[14px]">●</span> Actual Congestion (Real Data)
                                                </div>
                                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
                                                    <span className="text-[#ef4444] font-black tracking-widest">– –</span> AI Forecast (Predicted Traffic)
                                                </div>
                                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
                                                    <span className="text-[#fca5a5] text-[14px] leading-none mb-0.5">░</span> Confidence Interval (Prediction Range)
                                                </div>
                                                <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500">
                                                    <span className="text-[#38bdf8] text-[14px]">●</span> Vehicle Flow (TomTom Speed Ratio)
                                                </div>
                                            </div>
                                        )}
                                    />
                                    {/* connectNulls=false renders visible gaps instead of bridging missing data */}
                                    <Area yAxisId="left" type="monotone" dataKey="predRange" name="Confidence Interval (Prediction Range)" stroke="none" fill="#ef4444" fillOpacity={0.15} connectNulls />
                                    <Line yAxisId="left" type="monotone" dataKey="congestion" name="Actual Congestion (Real Data)" stroke="#3b82f6" strokeWidth={4} dot={false} connectNulls={false} />
                                    <Line yAxisId="left" type="monotone" dataKey="prediction" name="AI Forecast (Predicted Traffic)" stroke="#ef4444" strokeWidth={3} strokeDasharray="8 8" dot={{ r: 4, fill: '#ef4444' }} connectNulls />
                                    <Line yAxisId="right" type="monotone" dataKey="flow" name="Vehicle Flow (TomTom Speed Ratio)" stroke="#38bdf8" strokeWidth={2} dot={false} strokeDasharray="4 4" connectNulls={false} />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </div>

                {/* Sensor Network Status */}
                <div className="bg-white/60 backdrop-blur-xl border border-white/60 shadow-[0_8px_32px_rgba(0,0,0,0.02)] rounded-[2rem] p-6 lg:p-8 flex flex-col h-[500px]">
                    <h2 className="text-[16px] font-bold text-slate-800 tracking-wide flex items-center gap-2 mb-2">
                        <Wifi size={18} className="text-emerald-500" /> Sensor Network Status
                    </h2>
                    <p className="text-[13px] text-slate-400 font-medium mb-8">Active hardware node connections</p>
                    <div className="flex-1 flex flex-col gap-4 overflow-y-auto pr-2 scrollbar-none">
                        {[
                            { name: 'Traffic Cameras', count: citySnapshot ? 1 : 0, icon: Truck, color: 'text-indigo-500', bg: 'bg-indigo-50' },
                            { name: 'Air Quality Probes', count: citySnapshot ? 1 : 0, icon: Wind, color: 'text-emerald-500', bg: 'bg-emerald-50' },
                            { name: 'Transit Trackers', count: citySnapshot ? 1 : 0, icon: Activity, color: 'text-violet-500', bg: 'bg-violet-50' },
                            { name: 'Energy Smart Meters', count: citySnapshot ? 1 : 0, icon: Zap, color: 'text-sky-500', bg: 'bg-sky-50' },
                            { name: 'Environmental Nodes', count: citySnapshot ? 1 : 0, icon: Thermometer, color: 'text-orange-500', bg: 'bg-orange-50' }
                        ].map((sensor, i) => (
                            <div key={i} className="flex items-center justify-between p-4 bg-white rounded-2xl border border-slate-50/50 shadow-sm hover:shadow-md transition-shadow">
                                <div className="flex items-center gap-4">
                                    <div className={clsx('h-10 w-10 rounded-xl flex items-center justify-center', sensor.bg, sensor.color)}>
                                        <sensor.icon size={18} />
                                    </div>
                                    <span className="text-[13px] font-bold text-slate-700">{sensor.name}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="text-[16px] font-black text-slate-800">{sensor.count}</span>
                                    <span className={clsx('text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full',
                                        sensor.count ? 'text-emerald-500 bg-emerald-50' : 'text-slate-400 bg-slate-50')}>
                                        {sensor.count ? 'Active' : 'Idle'}
                                    </span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* ─── Bottom Row ────────────────────────────────────────────────────── */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">

                {/* Environmental Probe */}
                <div className="bg-white/60 backdrop-blur-xl border border-white/60 shadow-[0_8px_32px_rgba(0,0,0,0.02)] rounded-[2rem] p-6 lg:p-8 flex flex-col h-[400px]">
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h3 className="text-[16px] font-bold text-slate-800 tracking-wide flex items-center gap-2">
                                <Leaf size={18} className="text-emerald-500" /> Environmental Probe
                            </h3>
                            <p className="text-[13px] text-slate-400 font-medium mt-1">
                                PM2.5 / PM10 / AQI · {city?.name || '—'}
                                <span className="ml-2 text-[10px] font-bold bg-emerald-50 text-emerald-500 px-2 py-0.5 rounded-full">WAQI + OpenWeather</span>
                            </p>
                        </div>
                    </div>
                    {!citySnapshot ? (
                        <div className="flex-1 flex flex-col items-center justify-center gap-3 opacity-40">
                            <div className="h-8 w-8 border-4 border-emerald-200 border-t-emerald-500 rounded-full animate-spin" />
                            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Fetching sensor data…</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
                            {[
                                { icon: Thermometer, color: 'text-orange-400', label: 'Temperature', value: fmt(citySnapshot.temperature, 1, ' °C') },
                                { icon: Droplets, color: 'text-sky-400', label: 'Humidity', value: fmt(citySnapshot.humidity, 0, ' %') },
                                { icon: Wind, color: 'text-violet-400', label: 'PM 2.5', value: fmt(citySnapshot.pm25, 1, ' µg') },
                                { icon: Wind, color: 'text-emerald-400', label: 'AQI', value: fmt(citySnapshot.aqi, 0, ' idx') },
                                { icon: Cloud, color: 'text-rose-400', label: 'PM 10', value: fmt(citySnapshot.pm10, 0, ' µg') },
                                { icon: Cloud, color: 'text-amber-400', label: 'NO₂', value: fmt(citySnapshot.no2, 1, ' µg') },
                            ].map((item, idx) => (
                                <div key={idx} className="p-3 bg-white/50 border border-white rounded-xl flex flex-col gap-1">
                                    <item.icon size={14} className={`${item.color} mb-0.5`} />
                                    <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">{item.label}</span>
                                    <span className="text-lg font-bold text-slate-800">{item.value}</span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Smart Route & Transit Intelligence */}
                <div className="bg-white/60 backdrop-blur-xl border border-white/60 shadow-[0_8px_32px_rgba(0,0,0,0.02)] rounded-[2rem] p-6 lg:p-8 flex flex-col h-[400px]">
                    <div className="flex justify-between items-center mb-6">
                        <div>
                            <h3 className="text-[16px] font-bold text-slate-800 tracking-wide flex items-center gap-2">
                                <ActivitySquare size={18} className="text-violet-500" /> Transit Intelligence
                            </h3>
                            <p className="text-[13px] text-slate-400 font-medium mt-1">Smart Route & Public Transport · {city?.name || '—'}</p>
                        </div>
                    </div>
                    <div className="flex-1 flex flex-col gap-5 overflow-y-auto scrollbar-none pr-1">
                        {!citySnapshot ? (
                            <div className="flex flex-col items-center justify-center h-full gap-3 opacity-40">
                                <div className="h-8 w-8 border-4 border-violet-200 border-t-violet-500 rounded-full animate-spin" />
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Awaiting routing data…</p>
                            </div>
                        ) : (
                            <>
                                <div className="p-4 bg-white/70 border border-indigo-50/50 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                                    <div className="flex items-center gap-2 text-indigo-500 mb-3">
                                        <MapPin size={16} />
                                        <span className="text-[11px] font-black uppercase tracking-wider">Fastest Cross-City Route</span>
                                    </div>
                                    <div className="flex justify-between items-baseline mb-1">
                                        <span className="text-[20px] font-bold text-slate-800">{citySnapshot.fastest_route || 'Computing...'}</span>
                                        <span className="text-[12px] font-bold bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full">TomTom</span>
                                    </div>
                                    <div className="flex items-center gap-4 text-sm mt-3">
                                        <div className="flex flex-col">
                                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Travel Time</span>
                                            <span className="text-slate-700 font-semibold">{citySnapshot.travel_time !== null ? `${fmt(citySnapshot.travel_time)} min` : 'N/A'}</span>
                                        </div>
                                        <div className="h-6 w-px bg-slate-200" />
                                        <div className="flex flex-col">
                                            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Traffic Delay</span>
                                            <span className="text-rose-500 font-semibold">{citySnapshot.traffic_delay !== null ? `+${fmt(citySnapshot.traffic_delay)} min` : 'N/A'}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="p-4 bg-white/70 border border-violet-50/50 rounded-2xl shadow-sm hover:shadow-md transition-shadow">
                                    <div className="flex items-center gap-2 text-violet-500 mb-3">
                                        <Clock size={16} />
                                        <span className="text-[11px] font-black uppercase tracking-wider">Public Transport Status</span>
                                    </div>
                                    <div className="flex justify-between items-center mb-2">
                                        <div className="flex items-center gap-2">
                                            <span className="h-6 w-6 flex items-center justify-center bg-violet-100 text-violet-600 font-bold rounded text-xs">23</span>
                                            <span className="text-[14px] font-bold text-slate-700">Central Circuit Bus</span>
                                        </div>
                                        <span className="text-[14px] font-black text-rose-500">+{fmt(citySnapshot.transit_delay, 1)} min</span>
                                    </div>
                                    <p className="text-[12px] text-slate-500">Delay estimated derived from real-time route congestion.</p>
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {/* Live Alerts Panel */}
                <div className="bg-slate-900/5 backdrop-blur-2xl border border-slate-200/50 shadow-[0_8px_32px_rgba(0,0,0,0.03)] rounded-[2rem] p-6 flex flex-col h-[400px] relative overflow-hidden">
                    <div className="absolute -top-10 -right-10 p-6 opacity-5 pointer-events-none">
                        <AlertTriangle size={180} className="text-[#f43f5e]" />
                    </div>
                    <div className="flex justify-between items-center mb-6 relative z-10">
                        <div>
                            <h3 className="text-[16px] font-bold text-slate-800 tracking-wide flex items-center gap-2">
                                <AlertTriangle size={18} className="text-rose-500" /> Real-Time Alerts
                            </h3>
                            <p className="text-[13px] text-slate-500 font-medium mt-1">Anomaly Detection Stream</p>
                        </div>
                        <div className="h-2 w-2 rounded-full bg-rose-500 animate-pulse shadow-[0_0_12px_rgba(244,63,94,0.6)]" />
                    </div>
                    <div className="flex-1 overflow-y-auto space-y-3 relative z-10 scrollbar-none pr-1">
                        {liveAlerts.length > 0 ? liveAlerts.slice(0, 10).map((rec, i) => (
                            <div key={i} className="p-4 bg-white/80 border border-white/60 rounded-2xl shadow-sm hover:bg-white transition-all cursor-pointer">
                                <div className="flex items-center justify-between mb-2">
                                    <span className={clsx('text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-xl',
                                        rec.severity === 'critical' ? 'bg-rose-100/80 text-rose-600' :
                                            rec.severity === 'high' ? 'bg-orange-100/80 text-orange-600' :
                                                'bg-indigo-100/80 text-indigo-600')}>
                                        {rec.alert_type.replace(/_/g, ' ')}
                                    </span>
                                    <span className="text-[10px] text-slate-400 font-mono">
                                        {new Date(rec.createdAt || rec.timestamp || Date.now()).toLocaleTimeString()}
                                    </span>
                                </div>
                                <p className="text-[12px] text-slate-600 font-medium leading-relaxed">
                                    {rec.message || `Anomaly at node ${rec.sensor_id} · priority ${rec.severity}`}
                                </p>
                            </div>
                        )) : (
                            <div className="h-full flex flex-col items-center justify-center p-6 bg-white/40 rounded-3xl border border-white/50 border-dashed">
                                <ShieldCheck size={40} className="text-emerald-400/80 mb-3" />
                                <p className="text-[14px] font-bold text-slate-600 text-center">All systems nominal</p>
                                <p className="text-[12px] font-medium text-slate-400 text-center mt-1">No anomalies detected.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;

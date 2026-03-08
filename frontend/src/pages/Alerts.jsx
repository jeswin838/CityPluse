import React, { useState, useEffect } from 'react';
import clsx from 'clsx';
import { useSocket } from '../context/SocketContext';
import { useCity } from '../context/CityContext';
import { AlertCircle, Clock, CheckCircle2, TrendingUp, ShieldCheck, Zap, BrainCircuit, MapPin, RefreshCw } from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const Alerts = () => {
    const { liveAlerts } = useSocket();
    const { city, citySnapshot, snapshotLoading, predictionMeta } = useCity();
    const [acknowledgedIds, setAcknowledgedIds] = useState(new Set());
    const [cityLoading, setCityLoading] = useState(false);

    // Clear acknowledged IDs and show loading spinner when city changes
    useEffect(() => {
        if (!city) return;
        setAcknowledgedIds(new Set());
        setCityLoading(true);
        const t = setTimeout(() => setCityLoading(false), 4000);
        return () => clearTimeout(t);
    }, [city?.name]);

    // ── Build forecast chart data from citySnapshot.predicted_traffic ─────────
    const forecastData = (() => {
        const preds = citySnapshot?.predicted_traffic || [];
        return preds.map((val, idx) => ({
            label: `+${(idx + 1) * 3}m`,
            congestion: parseFloat(Number(val).toFixed(1)),
            threshold: 80      // reference line
        }));
    })();

    // ── Current real-time metrics for the AI panel status row ─────────────────
    const currentAQI = citySnapshot?.aqi ?? null;
    const currentCongestion = citySnapshot?.traffic_congestion ?? null;
    const currentPM25 = citySnapshot?.pm25 ?? null;

    const visibleAlerts = liveAlerts.filter(a => !acknowledgedIds.has(a._id || a.timestamp?.toString()));
    const criticalCount = visibleAlerts.filter(a => a.severity === 'critical').length;
    const highCount = visibleAlerts.filter(a => a.severity === 'high').length;

    const handleAcknowledge = (id) => {
        setAcknowledgedIds(prev => new Set(prev).add(id));
    };

    const getSeverityConfig = (severity) => ({
        critical: { border: 'border-rose-100', bg: 'bg-rose-50/20', text: 'text-rose-500', badge: 'bg-rose-100/50 text-rose-600' },
        high: { border: 'border-sky-100', bg: 'bg-sky-50/20', text: 'text-sky-500', badge: 'bg-sky-100/50 text-sky-600' },
        medium: { border: 'border-lavender-100', bg: 'bg-lavender-50/20', text: 'text-indigo-500', badge: 'bg-lavender-100/50 text-indigo-600' },
        low: { border: 'border-mint-100', bg: 'bg-mint-50/20', text: 'text-mint-500', badge: 'bg-mint-100/50 text-mint-600' },
    }[severity] || { border: 'border-slate-100', bg: 'bg-white/20', text: 'text-slate-500', badge: 'bg-slate-100/50 text-slate-600' });

    // Color helper for forecast congestion value
    const congestionColor = (v) => v > 80 ? '#ef4444' : v > 40 ? '#f59e0b' : '#10b981';

    return (
        <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-6 duration-1000 pb-10">

            {/* ── Header (unchanged layout) ────────────────────────────────── */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-0">
                <div>
                    <h1 className="text-[28px] font-semibold tracking-tight text-slate-900 leading-tight">Security &amp; Anomalies</h1>
                    <p className="text-[12px] text-slate-500 font-medium mt-1 flex flex-wrap items-center gap-2">
                        AI-powered predictive urban anomaly detection
                        {city && (
                            <span className="inline-flex items-center gap-1 bg-indigo-50 text-indigo-600 px-2.5 py-0.5 rounded-full border border-indigo-100 font-black text-[10px] uppercase tracking-wider">
                                <MapPin size={10} />{city.name}
                            </span>
                        )}
                        {snapshotLoading && (
                            <span className="inline-flex items-center gap-1 text-indigo-500 font-bold text-[10px]">
                                <RefreshCw size={10} className="animate-spin" /> Refreshing…
                            </span>
                        )}
                    </p>
                </div>
                <div className="flex items-center gap-4">
                    <div className="badge-liquid flex items-center gap-3 py-3 px-6 bg-white/45 backdrop-blur-[25px] shadow-sm rounded-[22px] border border-white">
                        <div className={clsx('h-2 w-2 rounded-full', cityLoading ? 'bg-amber-400 animate-pulse' : 'bg-indigo-500 animate-pulse')} />
                        <span className="text-[11px] font-bold text-slate-500 tracking-wider uppercase">
                            {cityLoading ? 'Loading city data…' : `${visibleAlerts.length} System Events Active`}
                        </span>
                    </div>
                </div>
            </div>

            {/* ── Summary Grid (unchanged layout) ──────────────────────────── */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="liquid-card p-7 bg-rose-50/30 border-rose-100">
                    <p className="text-[12px] font-bold text-rose-500 uppercase tracking-widest mb-2">Critical Threats</p>
                    <p className="text-[32px] font-bold text-rose-600 tracking-tight">{criticalCount}</p>
                </div>
                <div className="liquid-card p-7 bg-sky-50/30 border-sky-100">
                    <p className="text-[12px] font-bold text-sky-500 uppercase tracking-widest mb-2">High Priority</p>
                    <p className="text-[32px] font-bold text-sky-600 tracking-tight">{highCount}</p>
                </div>
                <div className="liquid-card p-7 bg-lavender-50/30 border-lavender-100">
                    <p className="text-[12px] font-bold text-indigo-500 uppercase tracking-widest mb-2">System Events</p>
                    <p className="text-[32px] font-bold text-indigo-600 tracking-tight">{visibleAlerts.length}</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">

                {/* ── Alert List (unchanged layout) ─────────────────────── */}
                <div className="lg:col-span-2 space-y-5">
                    {cityLoading ? (
                        <div className="chart-wrapper p-10 flex flex-col items-center justify-center gap-4 min-h-[200px]">
                            <div className="h-10 w-10 border-4 border-indigo-200 border-t-indigo-500 rounded-full animate-spin" />
                            <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest">Syncing anomaly sensors for {city?.name}…</p>
                        </div>
                    ) : visibleAlerts.length === 0 ? (
                        <div className="flex flex-col gap-5">
                            <div className="chart-wrapper p-10 text-center flex justify-between items-center bg-gradient-to-r from-emerald-50 to-white">
                                <div className="text-left">
                                    <h3 className="text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-3">
                                        <ShieldCheck className="text-emerald-500" /> System Nominal
                                    </h3>
                                    <p className="text-sm text-slate-500 mt-2 font-medium">Zero critical anomalies detected. AI monitoring is active.</p>
                                </div>
                                <div className="h-4 w-4 rounded-full bg-emerald-400 animate-ping" />
                            </div>
                            <div className="liquid-card p-5 border border-slate-100 flex items-center justify-between opacity-70">
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Routine Audit</span>
                                    <span className="text-[13px] font-bold text-slate-700">Checking Regional Grid Stability</span>
                                </div>
                                <span className="text-[10px] bg-slate-100 px-3 py-1 rounded-full text-slate-500 font-bold uppercase tracking-wider animate-pulse">Scanning</span>
                            </div>
                            <div className="liquid-card p-5 border border-slate-100 flex items-center justify-between opacity-70">
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">Node Sync</span>
                                    <span className="text-[13px] font-bold text-slate-700">Verifying Transit Telemetries</span>
                                </div>
                                <span className="text-[10px] bg-slate-100 px-3 py-1 rounded-full text-emerald-500 font-bold uppercase tracking-wider shadow-sm border border-emerald-100">Verified</span>
                            </div>
                        </div>
                    ) : (
                        visibleAlerts.map((alert, i) => {
                            const cfg = getSeverityConfig(alert.severity);
                            return (
                                <div key={i} className={clsx(
                                    'liquid-card p-5 md:p-7 border flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-0 group transition-all duration-500 hover:scale-[1.01] hover:shadow-[0_20px_40px_rgba(0,0,0,0.04)]',
                                    cfg.border, cfg.bg
                                )}>
                                    <div className="flex items-center gap-4 md:gap-7">
                                        <div className={clsx(
                                            'h-12 w-12 md:h-14 md:w-14 rounded-[18px] md:rounded-[22px] flex items-center justify-center bg-white shadow-sm border border-white transition-transform group-hover:rotate-12 flex-shrink-0',
                                            cfg.text
                                        )}>
                                            <Zap size={24} />
                                        </div>
                                        <div>
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                                                <h3 className="text-base md:text-lg font-extrabold text-slate-900 capitalize tracking-tight leading-none">
                                                    {alert.alert_type?.replace(/_/g, ' ')}
                                                </h3>
                                                <span className={clsx('text-[9px] font-black px-3 py-1 rounded-xl tracking-[0.2em] uppercase', cfg.badge)}>
                                                    {alert.severity}
                                                </span>
                                            </div>
                                            {/* Show message if provided (new real-time alerts include one) */}
                                            {alert.message && (
                                                <p className="text-[12px] text-slate-500 font-medium mt-1.5 leading-relaxed max-w-md">{alert.message}</p>
                                            )}
                                            <div className="flex flex-wrap items-center gap-2 md:gap-5 mt-2">
                                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.15em]">
                                                    Node <span className="text-slate-600 ml-1">{alert.sensor_id}</span>
                                                </p>
                                                <div className="hidden md:block h-1 w-1 rounded-full bg-slate-200" />
                                                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.15em] flex items-center gap-2">
                                                    <Clock size={12} className="text-slate-300" />
                                                    {new Date(alert.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => handleAcknowledge(alert._id || alert.timestamp?.toString())}
                                        className="w-full md:w-auto mt-4 md:mt-0 h-11 px-7 rounded-2xl text-[10px] font-black uppercase tracking-[0.2em] bg-white border border-white text-slate-400 hover:text-indigo-600 hover:shadow-xl transition-all active:scale-95 flex-shrink-0"
                                    >
                                        Dismiss
                                    </button>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* ── AI Prediction Panel (same layout, real data) ─────────── */}
                <div className="chart-wrapper p-7 flex flex-col gap-6 sticky top-4">
                    <div className="flex items-center justify-between z-10">
                        <div>
                            <h3 className="text-[14px] font-medium text-slate-800 tracking-wide">AI Traffic Forecast</h3>
                            <p className="text-[12px] text-slate-400 font-normal mt-1">
                                Anomaly Prediction · {city?.name || '—'}
                            </p>
                            {predictionMeta.model !== 'unavailable' && (
                                <p className="text-[10px] font-bold text-violet-500 uppercase tracking-wider mt-0.5">
                                    {predictionMeta.model.replace(/_/g, ' ')}
                                    {predictionMeta.confidence > 0 && ` · ${Math.round(predictionMeta.confidence * 100)}% conf.`}
                                </p>
                            )}
                        </div>
                        <BrainCircuit className="text-violet-500 h-5 w-5" />
                    </div>

                    {/* Live metric pills (new, but using existing card width) */}
                    {citySnapshot && (
                        <div className="grid grid-cols-3 gap-2">
                            {[
                                { label: 'AQI', value: currentAQI != null ? Math.round(currentAQI) : '--', warn: currentAQI > 150 },
                                { label: 'PM2.5', value: currentPM25 != null ? currentPM25.toFixed(1) : '--', warn: currentPM25 > 75 },
                                { label: 'Cong.', value: currentCongestion != null ? `${Math.round(currentCongestion)}%` : '--', warn: currentCongestion > 80 }
                            ].map(m => (
                                <div key={m.label} className={clsx(
                                    'flex flex-col items-center py-2 rounded-xl text-center border',
                                    m.warn ? 'bg-rose-50 border-rose-100' : 'bg-slate-50 border-slate-100'
                                )}>
                                    <span className={clsx('text-[16px] font-black', m.warn ? 'text-rose-600' : 'text-slate-800')}>{m.value}</span>
                                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">{m.label}</span>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Forecast chart — real API predictions */}
                    {forecastData.length === 0 ? (
                        <div className="h-48 flex items-center justify-center">
                            <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest text-center px-4">
                                {snapshotLoading
                                    ? 'Fetching predictions…'
                                    : 'Insufficient data samples for traffic prediction'}
                            </p>
                        </div>
                    ) : (
                        <div className="h-48">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={forecastData} margin={{ top: 5, right: 5, left: -28, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="forecastGrad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#a78bfa" stopOpacity={0.25} />
                                            <stop offset="95%" stopColor="#a78bfa" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="6 6" stroke="#f1f5f9" vertical={false} />
                                    <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 700 }} axisLine={false} tickLine={false} />
                                    <YAxis domain={[0, 100]} tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 700 }} axisLine={false} tickLine={false} />
                                    <Tooltip
                                        content={({ active, payload }) => active && payload?.length ? (
                                            <div className="bg-white/90 border border-slate-100 px-3 py-2 rounded-xl shadow text-[11px] font-bold text-slate-700">
                                                {payload[0]?.payload?.label}: <span style={{ color: congestionColor(payload[0]?.value) }}>{payload[0]?.value?.toFixed(1)}%</span>
                                            </div>
                                        ) : null}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="congestion"
                                        name="Forecast"
                                        stroke="#8b5cf6"
                                        strokeWidth={3}
                                        strokeDasharray="7 4"
                                        fill="url(#forecastGrad)"
                                        dot={{ r: 5, fill: '#8b5cf6', stroke: '#fff', strokeWidth: 2 }}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    )}

                    {/* Congestion legend (unchanged) */}
                    <div className="space-y-4 pt-4 border-t border-slate-50">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Normal</span>
                            </div>
                            <span className="text-[10px] font-black text-slate-700">&lt; 40%</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Moderate</span>
                            </div>
                            <span className="text-[10px] font-black text-slate-700">40–75%</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">High Risk</span>
                            </div>
                            <span className="text-[10px] font-black text-slate-700">&gt; 75%</span>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default Alerts;

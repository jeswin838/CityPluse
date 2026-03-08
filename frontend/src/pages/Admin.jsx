import React, { useState, useEffect } from 'react';
import clsx from 'clsx';
import {
    Plus, Edit2, Trash2, ShieldAlert, X, Users, Settings,
    Activity, Server, CheckCircle2, AlertTriangle, Radio,
    Database, Cpu, Globe, SignalHigh, Clock
} from 'lucide-react';
import { useCity } from '../context/CityContext';

const Admin = ({ token }) => {
    const { city, apiHealth, liveAlerts } = useCity();
    const [activeSection, setActiveSection] = useState('sensors');
    const [sensors, setSensors] = useState([]);
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingSensor, setEditingSensor] = useState(null);
    const [formData, setFormData] = useState({
        sensor_id: '',
        sensor_type: 'traffic',
        location_lat: '',
        location_lng: '',
        status: 'active'
    });

    const fetchData = async () => {
        setLoading(true);
        try {
            const [sensorsRes, usersRes] = await Promise.all([
                fetch('http://localhost:5055/api/admin/sensors', {
                    headers: { 'Authorization': `Bearer ${token}` }
                }),
                fetch('http://localhost:5055/api/admin/users', {
                    headers: { 'Authorization': `Bearer ${token}` }
                })
            ]);

            if (sensorsRes.ok) setSensors(await sensorsRes.json());
            if (usersRes.ok) setUsers(await usersRes.json());
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [token]);

    const handleDeleteUser = async (user) => {
        if (!window.confirm(`Are you sure you want to remove ${user.name} from the system?`)) return;
        try {
            const res = await fetch(`http://localhost:5055/api/admin/users/${user._id}`, {
                method: 'DELETE',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.ok) {
                setUsers(prev => prev.filter(u => u._id !== user._id));
            }
        } catch (e) { console.error(e); }
    };

    const handleUpdateRole = async (userId, newRole) => {
        try {
            const res = await fetch(`http://localhost:5055/api/admin/users/${userId}/role`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ role: newRole })
            });
            if (res.ok) {
                const updatedUser = await res.json();
                setUsers(prev => prev.map(u => u._id === userId ? { ...u, role: updatedUser.role } : u));
            } else {
                const err = await res.json();
                alert(err.error || "Failed to update role");
            }
        } catch (e) { console.error(e); }
    };

    const handleToggleSensor = async (sensor) => {
        const newStatus = sensor.status === 'active' ? 'inactive' : 'active';
        try {
            const res = await fetch(`http://localhost:5055/api/admin/sensors/${sensor._id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ status: newStatus })
            });
            if (res.ok) {
                setSensors(prev => prev.map(s => s._id === sensor._id ? { ...s, status: newStatus } : s));
            }
        } catch (e) { console.error(e); }
    };

    const handleSensorSubmit = async (e) => {
        e.preventDefault();
        try {
            const dataToSubmit = {
                ...formData,
                location_lat: parseFloat(formData.location_lat),
                location_lng: parseFloat(formData.location_lng)
            };
            const res = await fetch('http://localhost:5055/api/admin/sensors', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(dataToSubmit)
            });
            if (res.ok) {
                const newSensor = await res.json();
                setSensors(prev => [...prev, newSensor]);
                setIsModalOpen(false);
                setFormData({
                    sensor_id: '',
                    sensor_type: 'traffic',
                    location_lat: '',
                    location_lng: '',
                    status: 'active'
                });
            }
        } catch (e) { console.error(e); }
    };

    const getStatusBadge = (status) => {
        const baseClass = "px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest flex items-center gap-2 border shadow-sm transition-all duration-300";
        if (status === 'active') return <span className={`${baseClass} bg-emerald-50 text-emerald-600 border-emerald-100/50 group-hover:bg-emerald-100`}><div className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />{status}</span>;
        if (status === 'inactive') return <span className={`${baseClass} bg-slate-50 text-slate-500 border-slate-100/50 group-hover:bg-slate-100`}><div className="h-1.5 w-1.5 rounded-full bg-slate-400" />{status}</span>;
        return <span className={`${baseClass} bg-amber-50 text-amber-600 border-amber-100/50 group-hover:bg-amber-100`}><div className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />{status}</span>;
    };

    const sections = [
        { id: 'users', label: 'Identity Management', icon: Users, count: users.length },
        { id: 'sensors', label: 'Hardware Topology', icon: Radio, count: sensors.length },
        { id: 'system', label: 'System Health', icon: Cpu, count: 'Stable' },
        { id: 'alerts', label: 'Live Incident Feed', icon: ShieldAlert, count: liveAlerts.length }
    ];

    return (
        <div className="flex flex-col gap-8 animate-in fade-in slide-in-from-bottom-8 duration-1000 pb-20">
            {/* Header Area */}
            <div className="flex justify-between items-end">
                <div>
                    <h1 className="text-[32px] font-semibold tracking-tight text-slate-900 leading-tight">Admin Console</h1>
                    <p className="text-[12px] text-slate-500 font-bold uppercase tracking-[0.15em] mt-2 flex items-center gap-2">
                        <span className="h-2 w-2 rounded-full bg-indigo-500 shadow-[0_0_8px_rgba(99,102,241,0.5)] animate-pulse" />
                        Infrastructure Control Center
                    </p>
                </div>
                <div className="flex gap-4">
                    <button
                        onClick={() => fetchData()}
                        className="h-12 w-12 flex items-center justify-center bg-white/45 backdrop-blur-md border border-white rounded-[24px] text-slate-500 hover:text-indigo-600 transition-all hover:scale-110 active:scale-90"
                    >
                        <Settings size={20} className="animate-[spin_10s_linear_infinite]" />
                    </button>
                    <button
                        onClick={() => setIsModalOpen(true)}
                        className="h-12 px-6 bg-slate-900 hover:bg-slate-800 text-white shadow-xl rounded-[24px] text-[11px] font-black uppercase tracking-widest flex items-center gap-3 transition-all active:scale-95 group">
                        <Plus size={16} /> Deploy Asset
                    </button>
                </div>
            </div>

            {/* Metrics Ribbon */}
            <div className="grid grid-cols-4 gap-6">
                {[
                    { label: 'Total Operators', val: users.length, icon: Users, c: 'text-indigo-600', bg: 'bg-indigo-50/50' },
                    { label: 'Network Nodes', val: sensors.length, icon: Radio, c: 'text-emerald-600', bg: 'bg-emerald-50/50' },
                    { label: 'API Uptime', val: '99.9%', icon: Globe, c: 'text-sky-600', bg: 'bg-sky-50/50' },
                    { label: 'Active Alerts', val: liveAlerts.length, icon: AlertTriangle, c: 'text-rose-600', bg: 'bg-rose-50/50' }
                ].map((stat, i) => (
                    <div key={i} className="bg-white/45 backdrop-blur-[25px] border border-white p-6 rounded-[32px] shadow-[0_15px_30px_rgba(0,0,0,0.04)] group hover:scale-[1.02] transition-all duration-500">
                        <div className="flex justify-between items-start mb-4">
                            <div className={`h-12 w-12 rounded-[18px] ${stat.bg} ${stat.c} flex items-center justify-center group-hover:scale-110 transition-transform duration-500`}>
                                <stat.icon size={22} strokeWidth={2.5} />
                            </div>
                            <span className="text-[10px] font-black text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity">Live Data</span>
                        </div>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">{stat.label}</p>
                        <h4 className="text-[28px] font-semibold text-slate-900 mt-2 tracking-tight">{stat.val}</h4>
                    </div>
                ))}
            </div>

            {/* Navigation Tabs */}
            <div className="flex gap-4 p-1.5 bg-white/45 backdrop-blur-[25px] border border-white rounded-[32px] w-fit shadow-sm">
                {sections.map(s => (
                    <button
                        key={s.id}
                        onClick={() => setActiveSection(s.id)}
                        className={clsx(
                            "h-12 px-6 rounded-[24px] flex items-center gap-3 transition-all duration-500 group",
                            activeSection === s.id
                                ? "bg-white text-indigo-600 shadow-[0_10px_20px_rgba(0,0,0,0.06)] border border-slate-100"
                                : "text-slate-500 hover:text-slate-800"
                        )}
                    >
                        <s.icon size={18} className={clsx(activeSection === s.id ? "text-indigo-600" : "text-slate-400 group-hover:text-slate-600")} />
                        <span className="text-[11px] font-black uppercase tracking-widest">{s.label}</span>
                        {typeof s.count === 'number' && (
                            <span className={clsx(
                                "h-5 px-2 rounded-full text-[9px] font-black border flex items-center justify-center transition-colors",
                                activeSection === s.id ? "bg-indigo-50 border-indigo-100 text-indigo-600" : "bg-slate-50 border-slate-100 text-slate-400"
                            )}>
                                {s.count}
                            </span>
                        )}
                    </button>
                ))}
            </div>

            {/* Content Area */}
            <div className={`bg-white/45 backdrop-blur-[25px] border border-white rounded-[40px] shadow-[0_30px_60px_rgba(0,0,0,0.06)] min-h-[500px] overflow-hidden transition-all duration-700`}>
                {loading ? (
                    <div className="p-32 flex flex-col items-center gap-8 animate-pulse text-center">
                        <div className="h-20 w-20 border-4 border-slate-100 border-t-indigo-500 rounded-full animate-spin" />
                        <p className="text-[12px] font-black text-slate-400 uppercase tracking-[0.2em] leading-relaxed">
                            Synchronizing Global<br />Network Topology...
                        </p>
                    </div>
                ) : (
                    <div className="animate-in fade-in duration-1000">
                        {activeSection === 'users' && (
                            <div className="p-8">
                                <div className="grid grid-cols-2 gap-6">
                                    {users.map(u => (
                                        <div key={u._id} className="p-6 bg-white/60 border border-white rounded-[32px] flex items-center gap-5 group hover:bg-white transition-all duration-500 shadow-sm hover:shadow-md">
                                            <div className="h-16 w-16 rounded-[24px] bg-slate-100 flex items-center justify-center text-slate-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-all duration-500">
                                                <Users size={32} strokeWidth={1} />
                                            </div>
                                            <div className="flex-1">
                                                <h5 className="text-[15px] font-semibold text-slate-900 leading-tight">{u.name}</h5>
                                                <p className="text-[12px] text-slate-400 font-medium">{u.email}</p>
                                                <div className="flex gap-2 mt-3">
                                                    <select
                                                        value={u.role}
                                                        onChange={(e) => handleUpdateRole(u._id, e.target.value)}
                                                        className={clsx(
                                                            "h-8 px-3 rounded-full text-[9px] font-black uppercase tracking-widest border transition-colors outline-none cursor-pointer",
                                                            u.role === 'admin' ? "bg-indigo-50 text-indigo-600 border-indigo-100" :
                                                                u.role === 'operator' ? "bg-emerald-50 text-emerald-600 border-emerald-100" :
                                                                    "bg-slate-50 text-slate-500 border-slate-100"
                                                        )}
                                                    >
                                                        <option value="user">User</option>
                                                        <option value="operator">Operator</option>
                                                        <option value="admin">Admin</option>
                                                    </select>
                                                </div>
                                            </div>
                                            <div className="flex gap-2">
                                                <button className="h-10 w-10 flex items-center justify-center text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"><Edit2 size={16} /></button>
                                                <button
                                                    onClick={() => handleDeleteUser(u)}
                                                    className="h-10 w-10 flex items-center justify-center text-slate-300 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                                                >
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {activeSection === 'sensors' && (
                            <table className="w-full text-left">
                                <thead>
                                    <tr className="border-b border-slate-100/50">
                                        <th className="py-6 px-10 text-[10px] font-black text-slate-400 uppercase tracking-widest">Topology Path</th>
                                        <th className="py-6 px-10 text-[10px] font-black text-slate-400 uppercase tracking-widest">Class</th>
                                        <th className="py-6 px-10 text-[10px] font-black text-slate-400 uppercase tracking-widest">Live Flow State</th>
                                        <th className="py-6 px-10 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Cluster Override</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100/50">
                                    {sensors.map(s => (
                                        <tr key={s._id} className="group hover:bg-white/80 transition-all duration-500">
                                            <td className="py-6 px-10">
                                                <div className="flex items-center gap-4">
                                                    <div className="h-10 w-10 rounded-[14px] bg-slate-100/50 flex items-center justify-center text-slate-400 group-hover:bg-white group-hover:text-indigo-500 transition-all shadow-sm">
                                                        <SignalHigh size={18} strokeWidth={2.5} />
                                                    </div>
                                                    <div>
                                                        <p className="text-[13px] font-bold text-slate-800 font-mono tracking-tight leading-none">{s.sensor_id}</p>
                                                        <p className="text-[11px] text-slate-400 font-medium mt-2">{s.location_lat.toFixed(4)}°N / {s.location_lng.toFixed(4)}°W</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-6 px-10">
                                                <span className="text-[11px] font-black text-slate-500 uppercase tracking-widest bg-slate-100/50 px-3 py-1 rounded-lg border border-slate-100/50">{s.sensor_type}</span>
                                            </td>
                                            <td className="py-6 px-10">{getStatusBadge(s.status)}</td>
                                            <td className="py-6 px-10 text-right">
                                                <button
                                                    onClick={() => handleToggleSensor(s)}
                                                    className={clsx(
                                                        "h-10 px-5 rounded-xl text-[10px] font-black uppercase tracking-[0.15em] transition-all active:scale-95 shadow-sm border",
                                                        s.status === 'active'
                                                            ? "bg-rose-50 text-rose-500 border-rose-100 hover:bg-rose-100"
                                                            : "bg-emerald-50 text-emerald-600 border-emerald-100 hover:bg-emerald-100"
                                                    )}
                                                >
                                                    {s.status === 'active' ? 'Deactivate' : 'Reactivate'}
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}

                        {activeSection === 'system' && (
                            <div className="p-10 space-y-8">
                                <div className="grid grid-cols-2 gap-8">
                                    <div className="p-8 bg-white/60 border border-white rounded-[40px] shadow-sm hover:shadow-md transition-all duration-500 group">
                                        <div className="flex items-center justify-between mb-8">
                                            <div className="flex items-center gap-4">
                                                <div className="h-14 w-14 rounded-[22px] bg-sky-50 text-sky-500 flex items-center justify-center group-hover:scale-110 transition-all">
                                                    <Server size={28} />
                                                </div>
                                                <div>
                                                    <h6 className="text-[16px] font-semibold text-slate-900 leading-none">Core Microservices</h6>
                                                    <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest mt-2 px-1">Node.js Engine</p>
                                                </div>
                                            </div>
                                            <CheckCircle2 className="text-emerald-500" size={24} />
                                        </div>
                                        <div className="space-y-4">
                                            {[
                                                { label: 'Cluster Latency', val: '12ms', color: 'bg-emerald-500' },
                                                { label: 'DB Connection', val: 'Persistent', color: 'bg-emerald-400' },
                                                { label: 'Worker Threads', val: 'Active (8)', color: 'bg-sky-500' }
                                            ].map((m, i) => (
                                                <div key={i} className="flex justify-between items-center bg-white/40 p-4 rounded-2xl border border-white/50">
                                                    <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">{m.label}</span>
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[12px] font-black text-slate-700">{m.val}</span>
                                                        <div className={`h-1.5 w-1.5 rounded-full ${m.color}`} />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="p-8 bg-white/60 border border-white rounded-[40px] shadow-sm hover:shadow-md transition-all duration-500 group">
                                        <div className="flex items-center justify-between mb-8">
                                            <div className="flex items-center gap-4">
                                                <div className="h-14 w-14 rounded-[22px] bg-violet-50 text-violet-500 flex items-center justify-center group-hover:scale-110 transition-all">
                                                    <Activity size={28} />
                                                </div>
                                                <div>
                                                    <h6 className="text-[16px] font-semibold text-slate-900 leading-none">API Health Mesh</h6>
                                                    <p className="text-[11px] text-slate-400 font-bold uppercase tracking-widest mt-2 px-1">External Integrations</p>
                                                </div>
                                            </div>
                                            <Radio className="text-emerald-400 animate-pulse" size={24} />
                                        </div>
                                        <div className="space-y-4">
                                            {Object.entries(apiHealth || {}).map(([key, val], i) => (
                                                <div key={i} className="flex justify-between items-center bg-white/40 p-4 rounded-2xl border border-white/50 capitalize">
                                                    <span className="text-[11px] font-black text-slate-400 uppercase tracking-widest">{key.replace('_', ' ')}</span>
                                                    <div className="flex items-center gap-3">
                                                        <span className="text-[12px] font-black text-slate-700">{val ? 'Operational' : 'Sync Latency'}</span>
                                                        <div className={`h-1.5 w-1.5 rounded-full ${val ? 'bg-emerald-500' : 'bg-rose-500 animate-ping'}`} />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeSection === 'alerts' && (
                            <div className="p-10">
                                {liveAlerts.length === 0 ? (
                                    <div className="py-32 flex flex-col items-center gap-6 text-slate-300">
                                        <Database size={48} strokeWidth={1} />
                                        <p className="text-[11px] font-black uppercase tracking-[0.2em]">No Active Anomalies Detected.</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {liveAlerts.map((alert, i) => (
                                            <div key={i} className="p-6 bg-white/60 border border-white rounded-[32px] flex items-center gap-6 shadow-sm group hover:scale-[1.01] transition-all duration-500">
                                                <div className={clsx(
                                                    "h-14 w-14 rounded-[20px] flex items-center justify-center shadow-lg transform group-hover:rotate-12 transition-transform",
                                                    alert.severity === 'critical' ? 'bg-rose-500 text-white' : 'bg-amber-500 text-white'
                                                )}>
                                                    <AlertTriangle size={24} />
                                                </div>
                                                <div className="flex-1">
                                                    <div className="flex items-center gap-3 mb-1">
                                                        <h6 className="text-[15px] font-semibold text-slate-900 leading-none capitalize">{alert.alert_type.replace(/_/g, ' ')}</h6>
                                                        <span className={clsx(
                                                            "px-2.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-widest",
                                                            alert.severity === 'critical' ? 'bg-rose-100 text-rose-600' : 'bg-amber-100 text-amber-600'
                                                        )}>
                                                            {alert.severity}
                                                        </span>
                                                    </div>
                                                    <p className="text-[12px] text-slate-500 font-medium">{alert.message}</p>
                                                </div>
                                                <div className="text-right flex flex-col items-end gap-2">
                                                    <div className="flex items-center gap-2 text-slate-400">
                                                        <Clock size={12} />
                                                        <span className="text-[10px] font-black uppercase tracking-tighter">{new Date(alert.timestamp).toLocaleTimeString()}</span>
                                                    </div>
                                                    <span className="text-[10px] font-black text-slate-300 uppercase tracking-widest bg-slate-50 px-3 py-1 rounded-lg">ID: {alert.sensor_id}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Asset Deployment Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 z-[200] flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setIsModalOpen(false)} />
                    <div className="relative bg-white rounded-[40px] shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in duration-300">
                        <div className="p-8 border-b border-slate-50 flex justify-between items-center bg-slate-50/50">
                            <div>
                                <h3 className="text-xl font-bold text-slate-900">Deploy New Asset</h3>
                                <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Infrastructure Provisioning</p>
                            </div>
                            <button onClick={() => setIsModalOpen(false)} className="h-10 w-10 flex items-center justify-center rounded-2xl hover:bg-white text-slate-400 hover:text-rose-500 transition-all">
                                <X size={20} />
                            </button>
                        </div>
                        <form onSubmit={handleSensorSubmit} className="p-8 space-y-6">
                            <div className="grid grid-cols-2 gap-6">
                                <div className="col-span-2">
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 block ml-1">Asset ID</label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="SEN-XXXX"
                                        className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-[13px] font-bold focus:bg-white focus:border-indigo-200 transition-all outline-none"
                                        value={formData.sensor_id}
                                        onChange={e => setFormData({ ...formData, sensor_id: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 block ml-1">Type</label>
                                    <select
                                        className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-[11px] font-black uppercase tracking-widest focus:bg-white focus:border-indigo-200 transition-all outline-none"
                                        value={formData.sensor_type}
                                        onChange={e => setFormData({ ...formData, sensor_type: e.target.value })}
                                    >
                                        <option value="traffic">Traffic Camera</option>
                                        <option value="environment">Environment Probe</option>
                                        <option value="transport">Transit Tracker</option>
                                        <option value="energy">Energy Meter</option>
                                        <option value="air_quality">Air Quality Probe</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 block ml-1">Initial Status</label>
                                    <select
                                        className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-[11px] font-black uppercase tracking-widest focus:bg-white focus:border-indigo-200 transition-all outline-none"
                                        value={formData.status}
                                        onChange={e => setFormData({ ...formData, status: e.target.value })}
                                    >
                                        <option value="active">Active</option>
                                        <option value="inactive">Inactive</option>
                                        <option value="maintenance">Maintenance</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 block ml-1">Latitude</label>
                                    <input
                                        type="number"
                                        step="0.0001"
                                        required
                                        placeholder="13.0827"
                                        className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-[13px] font-bold focus:bg-white focus:border-indigo-200 transition-all outline-none"
                                        value={formData.location_lat}
                                        onChange={e => setFormData({ ...formData, location_lat: e.target.value })}
                                    />
                                </div>
                                <div>
                                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2 block ml-1">Longitude</label>
                                    <input
                                        type="number"
                                        step="0.0001"
                                        required
                                        placeholder="80.2707"
                                        className="w-full h-14 bg-slate-50 border border-slate-100 rounded-2xl px-6 text-[13px] font-bold focus:bg-white focus:border-indigo-200 transition-all outline-none"
                                        value={formData.location_lng}
                                        onChange={e => setFormData({ ...formData, location_lng: e.target.value })}
                                    />
                                </div>
                            </div>
                            <button type="submit" className="w-full h-14 bg-indigo-600 hover:bg-slate-900 text-white rounded-[24px] shadow-xl text-[11px] font-black uppercase tracking-[0.2em] transition-all active:scale-[0.98] mt-4">
                                Confirm Deployment
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Admin;

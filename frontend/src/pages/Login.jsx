import React, { useState } from 'react';
import { Globe, Lock, Mail, Eye, EyeOff } from 'lucide-react';
import { Link } from 'react-router-dom';

const Login = ({ onLogin }) => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const res = await fetch('http://localhost:5055/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json();

            if (res.ok) {
                onLogin(data.token, data.user);
            } else {
                setError(data.error || 'Invalid credentials');
            }
        } catch (err) {
            setError('Login failed. Server unreachable.');
        }

        setLoading(false);
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-8 relative overflow-hidden">
            {/* Soft Organic Orbs */}
            <div className="absolute top-[-10%] right-[-5%] w-[40vw] h-[40vw] rounded-full bg-indigo-200/20 blur-[120px] animate-pulse pointer-events-none" />
            <div className="absolute bottom-[-10%] left-[-5%] w-[35vw] h-[35vw] rounded-full bg-emerald-200/20 blur-[100px] pointer-events-none" />

            <div className="w-full max-w-[420px] z-10 animate-in fade-in slide-in-from-bottom-8 duration-1000">
                {/* Branding */}
                <div className="text-center mb-12">
                    <div className="inline-flex items-center justify-center h-20 w-20 rounded-[32px] bg-white/45 backdrop-blur-[25px] shadow-[0_20px_40px_rgba(0,0,0,0.06)] border border-white mb-8 overflow-hidden group">
                        <Globe size={32} className="text-indigo-600 group-hover:scale-110 transition-transform duration-500 relative z-10" />
                    </div>
                    <h1 className="text-[36px] font-semibold tracking-tight text-slate-900 leading-none">CityPulse</h1>
                    <p className="text-[12px] font-bold text-slate-500 uppercase tracking-widest mt-4">Urban Intelligence System</p>
                </div>

                {/* Login Card */}
                <div className="bg-white/45 backdrop-blur-[25px] p-10 rounded-[32px] border border-white shadow-[0_30px_60px_rgba(0,0,0,0.08)] relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-300 via-sky-300 to-emerald-300" />

                    <div className="mb-10">
                        <h2 className="text-[18px] font-semibold text-slate-800 tracking-tight">Operator Access</h2>
                        <p className="text-[12px] text-slate-500 font-medium mt-1">Authenticate to access the command center</p>
                    </div>

                    {error && (
                        <div className="mb-8 p-4 rounded-2xl bg-rose-50 border border-rose-100/50 flex items-center gap-3 animate-in fade-in zoom-in duration-300">
                            <div className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                            <p className="text-[10px] font-black text-rose-600 uppercase tracking-widest">{error}</p>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-6">
                        <div className="space-y-2">
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1">Email Address</label>
                            <div className="relative">
                                <Mail className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                <input
                                    type="email"
                                    placeholder="operator@citypulse.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full h-14 pl-12 pr-5 bg-white/50 backdrop-blur-md border border-white rounded-[24px] focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:bg-white text-[13px] font-medium text-slate-800 transition-all shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]"
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider px-1">Encryption Key</label>
                            <div className="relative">
                                <Lock className="absolute left-5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full h-14 pl-12 pr-14 bg-white/50 backdrop-blur-md border border-white rounded-[24px] focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:bg-white text-[13px] font-medium text-slate-800 transition-all shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(p => !p)}
                                    className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-indigo-500 transition-colors"
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full h-14 bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm rounded-[24px] text-[11px] font-bold uppercase tracking-wider transition-all active:scale-95 disabled:opacity-50 mt-4"
                        >
                            {loading ? (
                                <span className="flex items-center justify-center gap-3">
                                    <div className="h-4 w-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                                    Synchronizing...
                                </span>
                            ) : 'Initialize Session'}
                        </button>
                    </form>

                    <div className="mt-8 pt-6 border-t border-slate-100/50 flex flex-col items-center gap-4">
                        <p className="text-[11px] font-bold text-slate-500">
                            Don't have an operator account? <Link to="/signup" className="text-indigo-600 hover:text-indigo-800 uppercase tracking-wider">Register Here</Link>
                        </p>
                        <div className="flex gap-2">
                            <span className="px-3 py-1.5 rounded-[12px] bg-white/50 backdrop-blur-md text-[11px] font-medium text-slate-500 border border-white">admin@test.com</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;

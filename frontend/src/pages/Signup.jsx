import React, { useState } from 'react';
import { Globe, Lock, User, Eye, EyeOff, Mail, ShieldAlert } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

const Signup = ({ onLogin }) => {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        if (password.length < 6) {
            setError('Password must be at least 6 characters');
            setLoading(false);
            return;
        }
        if (password !== confirmPassword) {
            setError('Passwords do not match');
            setLoading(false);
            return;
        }
        if (!email.match(/^\S+@\S+\.\S+$/)) {
            setError('Please enter a valid email address');
            setLoading(false);
            return;
        }

        try {
            const res = await fetch('http://localhost:5055/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password })
            });
            const data = await res.json();

            if (res.ok) {
                onLogin(data.token, data.user);
            } else {
                setError(data.error || 'Registration failed');
            }
        } catch (err) {
            setError('Registration failed. Server unreachable.');
        }

        setLoading(false);
    };

    return (
        <div className="min-h-screen flex items-center justify-center p-8 relative overflow-hidden bg-slate-50">
            {/* Soft Organic Orbs */}
            <div className="absolute top-[-10%] right-[-5%] w-[40vw] h-[40vw] rounded-full bg-indigo-200/20 blur-[120px] animate-pulse pointer-events-none" />
            <div className="absolute bottom-[-10%] left-[-5%] w-[35vw] h-[35vw] rounded-full bg-emerald-200/20 blur-[100px] pointer-events-none" />

            <div className="w-full max-w-[420px] z-10 animate-in fade-in slide-in-from-bottom-8 duration-1000 mt-10 mb-10">
                {/* Branding */}
                <div className="text-center mb-8">
                    <div className="inline-flex items-center justify-center h-16 w-16 rounded-[24px] bg-white/45 backdrop-blur-[25px] shadow-[0_20px_40px_rgba(0,0,0,0.06)] border border-white mb-6 overflow-hidden group">
                        <Globe size={24} className="text-indigo-600 group-hover:scale-110 transition-transform duration-500 relative z-10" />
                    </div>
                    <h1 className="text-[32px] font-semibold tracking-tight text-slate-900 leading-none">CityPulse</h1>
                    <p className="text-[11px] font-bold text-slate-500 uppercase tracking-widest mt-3">Operator Registration</p>
                </div>

                {/* Signup Card */}
                <div className="bg-white/45 backdrop-blur-[25px] p-8 rounded-[32px] border border-white shadow-[0_30px_60px_rgba(0,0,0,0.08)] relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-emerald-300 via-sky-300 to-indigo-300" />

                    {error && (
                        <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-100/50 flex items-center gap-3 animate-in fade-in zoom-in duration-300">
                            <div className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                            <p className="text-[10px] font-black text-rose-600 uppercase tracking-widest">{error}</p>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="space-y-5">
                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-1">Full Name</label>
                            <div className="relative">
                                <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                                <input
                                    type="text"
                                    placeholder="Jane Doe"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full h-12 pl-10 pr-4 bg-white/50 backdrop-blur-md border border-white rounded-[20px] focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:bg-white text-[12px] font-medium text-slate-800 transition-all shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-1">Email Address</label>
                            <div className="relative">
                                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                                <input
                                    type="email"
                                    placeholder="jane@citypulse.com"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full h-12 pl-10 pr-4 bg-white/50 backdrop-blur-md border border-white rounded-[20px] focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:bg-white text-[12px] font-medium text-slate-800 transition-all shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]"
                                />
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-1">Password</label>
                            <div className="relative">
                                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Min 6 characters"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full h-12 pl-10 pr-12 bg-white/50 backdrop-blur-md border border-white rounded-[20px] focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:bg-white text-[12px] font-medium text-slate-800 transition-all shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(p => !p)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-300 hover:text-indigo-500 transition-colors"
                                >
                                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider px-1">Confirm Password</label>
                            <div className="relative">
                                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="Confirm password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    className="w-full h-12 pl-10 pr-12 bg-white/50 backdrop-blur-md border border-white rounded-[20px] focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:bg-white text-[12px] font-medium text-slate-800 transition-all shadow-[inset_0_2px_4px_rgba(0,0,0,0.02)]"
                                />
                            </div>
                        </div>



                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full h-12 bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm rounded-[24px] text-[11px] font-bold uppercase tracking-wider transition-all active:scale-95 disabled:opacity-50 mt-2"
                        >
                            {loading ? (
                                <span className="flex items-center justify-center gap-3">
                                    <div className="h-4 w-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                                    Creating Account...
                                </span>
                            ) : 'Register'}
                        </button>
                    </form>

                    <div className="mt-8 pt-6 border-t border-slate-100/50 flex flex-col items-center gap-4">
                        <p className="text-[11px] font-bold text-slate-500">
                            Already have an account? <Link to="/login" className="text-indigo-600 hover:text-indigo-800 uppercase tracking-wider">Sign In</Link>
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Signup;
